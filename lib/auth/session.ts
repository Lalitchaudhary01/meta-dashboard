import { cookies, headers } from "next/headers";
import type { z } from "zod";
import type { AuditActionType, AuditStatus, Prisma } from "@prisma/client";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { sha256Hex } from "@/lib/auth/encryption";
import {
  clampSessionTimeoutMinutes,
  ORG_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signSessionCookieValue,
  verifySignedSessionCookie,
} from "@/lib/auth/session-cookie";
import { hasPermission } from "@/lib/permissions";
import {
  checkRateLimitDistributed,
} from "@/server/middleware/rate-limit";
import { fail, type ActionResult } from "@/types/api";

export {
  ORG_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signSessionCookieValue,
  verifySignedSessionCookie,
} from "./session-cookie";

export interface SessionOrganizationSummary {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  roleNames: string[];
}

export interface AuthSessionContext {
  sessionId: string;
  userId: string;
  userName: string;
  userEmail: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  workspaceId: string;
  workspaceName: string;
  memberId: string;
  roleIds: string[];
  roleNames: string[];
  permissions: string[];
  memberships: SessionOrganizationSummary[];
  ipAddress: string;
  userAgent: string;
}

export class AuthorizationError extends Error {
  public readonly code: "UNAUTHENTICATED" | "FORBIDDEN" | "DB_UNAVAILABLE";

  constructor(
    code: "UNAUTHENTICATED" | "FORBIDDEN" | "DB_UNAVAILABLE",
    message: string
  ) {
    super(message);
    this.code = code;
  }
}

export async function setSessionCookies(
  rawToken: string,
  organizationId: string,
  maxAgeSeconds = 60 * 60 * 24 * 7
): Promise<void> {
  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";
  const signed = signSessionCookieValue(rawToken);

  cookieStore.set(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: maxAgeSeconds,
  });

  cookieStore.set(ORG_COOKIE_NAME, organizationId, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export async function clearSessionCookies(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(ORG_COOKIE_NAME);
}

export async function getRequestMeta(): Promise<{
  ipAddress: string;
  userAgent: string;
}> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || "127.0.0.1";
  const userAgent = h.get("user-agent") ?? "Unknown";
  return { ipAddress, userAgent };
}

export interface OriginValidationOptions {
  refererHeader?: string | null;
  secFetchSite?: string | null;
}

function normalizeHostValue(hostHeader: string | null): string | null {
  if (!hostHeader) return null;
  const first = hostHeader.split(",")[0]?.trim().toLowerCase();
  return first || null;
}

function isHostMatchingAllowed(
  candidateHost: string,
  expectedHost: string | null,
  appUrl?: string
): boolean {
  if (expectedHost && candidateHost === expectedHost) {
    return true;
  }
  if (appUrl) {
    try {
      const configuredHost = new URL(appUrl).host.toLowerCase();
      if (candidateHost === configuredHost) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function isSameOriginHost(
  originHeader: string | null,
  hostHeader: string | null,
  appUrl?: string,
  options?: OriginValidationOptions
): boolean {
  if (options?.secFetchSite?.trim().toLowerCase() === "cross-site") {
    return false;
  }

  const normalizedHost = normalizeHostValue(hostHeader);

  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      return isHostMatchingAllowed(originHost, normalizedHost, appUrl);
    } catch {
      return false;
    }
  }

  // If Origin is omitted, verify Referer when present; reject cross-origin referers.
  if (options?.refererHeader) {
    try {
      const refererHost = new URL(options.refererHeader).host.toLowerCase();
      return isHostMatchingAllowed(refererHost, normalizedHost, appUrl);
    } catch {
      return false;
    }
  }

  return true;
}

export async function assertSameOriginForMutation(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  const trustProxy = process.env.TRUST_PROXY === "true";
  const host =
    (trustProxy ? h.get("x-forwarded-host") : null) ?? h.get("host");
  if (
    !isSameOriginHost(origin, host, process.env.NEXT_PUBLIC_APP_URL, {
      refererHeader: h.get("referer"),
      secFetchSite: h.get("sec-fetch-site"),
    })
  ) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Cross-origin mutation request rejected."
    );
  }
}

export async function getSessionContext(): Promise<AuthSessionContext | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawCookie) return null;

  const rawToken = verifySignedSessionCookie(rawCookie);
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          memberships: {
            where: {
              status: "ACTIVE",
              organization: { status: "ACTIVE" },
            },
            orderBy: { joinedAt: "asc" },
            include: {
              organization: {
                include: {
                  securitySettings: {
                    select: { sessionTimeout: true },
                  },
                  workspaces: {
                    orderBy: { createdAt: "asc" },
                    take: 1,
                  },
                },
              },
              userRoles: {
                include: {
                  role: {
                    include: {
                      rolePermissions: {
                        include: { permission: true },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt <= now ||
    session.user.status !== "ACTIVE"
  ) {
    return null;
  }

  const preferredOrgId = cookieStore.get(ORG_COOKIE_NAME)?.value;
  const activeMembership =
    session.user.memberships.find((m) => m.organizationId === preferredOrgId) ??
    session.user.memberships[0];

  if (!activeMembership || activeMembership.organization.workspaces.length === 0) {
    return null;
  }

  // Enforce organization session idle/lifetime policy if configured
  const timeoutMinutes = clampSessionTimeoutMinutes(
    activeMembership.organization.securitySettings?.sessionTimeout
  );
  const idleDeadline = new Date(
    session.lastActiveAt.getTime() + timeoutMinutes * 60_000
  );
  if (idleDeadline <= now) {
    await prisma.userSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return null;
  }

  // Throttled touch of lastActiveAt (every >= 5 minutes)
  if (now.getTime() - session.lastActiveAt.getTime() >= 5 * 60_000) {
    void prisma.userSession
      .update({
        where: { id: session.id },
        data: { lastActiveAt: now },
      })
      .catch(() => {});
    void prisma.organizationMember
      .update({
        where: { id: activeMembership.id },
        data: { lastActiveAt: now },
      })
      .catch(() => {});
  }

  const workspace = activeMembership.organization.workspaces[0];
  const roleIds = activeMembership.userRoles.map((ur) => ur.roleId);
  const roleNames = activeMembership.userRoles.map((ur) => ur.role.name);
  const permissions = Array.from(
    new Set(
      activeMembership.userRoles.flatMap((ur) =>
        ur.role.rolePermissions.map((rp) => rp.permission.key)
      )
    )
  );

  const memberships: SessionOrganizationSummary[] =
    session.user.memberships.map((m) => ({
      organizationId: m.organizationId,
      organizationName: m.organization.name,
      organizationSlug: m.organization.slug,
      roleNames: m.userRoles.map((ur) => ur.role.name),
    }));

  const meta = await getRequestMeta();

  return {
    sessionId: session.id,
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    organizationId: activeMembership.organizationId,
    organizationName: activeMembership.organization.name,
    organizationSlug: activeMembership.organization.slug,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    memberId: activeMembership.id,
    roleIds,
    roleNames,
    permissions,
    memberships,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  };
}

export async function requireAuth(
  requiredPermission?: string
): Promise<AuthSessionContext> {
  if (!isDatabaseConfigured()) {
    throw new AuthorizationError(
      "DB_UNAVAILABLE",
      "PostgreSQL DATABASE_URL is not configured."
    );
  }

  const ctx = await getSessionContext();
  if (!ctx) {
    throw new AuthorizationError(
      "UNAUTHENTICATED",
      "Authentication required. Please sign in to continue."
    );
  }

  if (
    requiredPermission &&
    !hasPermission(ctx.permissions, requiredPermission)
  ) {
    throw new AuthorizationError(
      "FORBIDDEN",
      `Missing required permission: ${requiredPermission}`
    );
  }

  return ctx;
}

export function mapZodFieldErrors(
  issues: readonly z.ZodIssue[]
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.join(".") || "_root";
    if (!fieldErrors[key]) {
      fieldErrors[key] = [];
    }
    fieldErrors[key].push(issue.message);
  }
  return fieldErrors;
}

export interface AuditWriteInput {
  module: string;
  category?: string;
  action: AuditActionType;
  entityType: string;
  entityId?: string;
  affectedResource?: string;
  description: string;
  status?: AuditStatus;
  changes?: Prisma.InputJsonValue;
  metadata?: Prisma.InputJsonValue;
  isSecurityEvent?: boolean;
}

export async function recordActivityLog(
  ctx: AuthSessionContext,
  entry: AuditWriteInput
): Promise<void> {
  await prisma.activityLog.create({
    data: {
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      module: entry.module,
      category: entry.category ?? entry.module,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      affectedResource: entry.affectedResource,
      description: entry.description,
      status: entry.status ?? "SUCCESS",
      changes: entry.changes,
      metadata: entry.metadata ?? {},
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      isSecurityEvent: Boolean(entry.isSecurityEvent),
    },
  });
}

export async function runAuthenticatedAction<
  TSchema extends z.ZodTypeAny,
  TOutput,
>(params: {
  permission?: string;
  schema: TSchema;
  input: unknown;
  rateLimitKey?: string;
  maxRequestsPerMinute?: number;
  handler: (
    ctx: AuthSessionContext,
    parsed: z.infer<TSchema>
  ) => Promise<TOutput>;
}): Promise<ActionResult<TOutput>> {
  try {
    await assertSameOriginForMutation();
    const ctx = await requireAuth(params.permission);

    if (params.rateLimitKey) {
      const limit = await checkRateLimitDistributed(
        `${params.rateLimitKey}:${ctx.organizationId}:${ctx.userId}`,
        params.maxRequestsPerMinute ?? 60,
        60_000
      );
      if (!limit.allowed) {
        return fail(
          `Too many requests. Try again in ${limit.retryAfterSeconds}s.`
        );
      }
    }

    const parsed = params.schema.safeParse(params.input);
    if (!parsed.success) {
      return fail(
        "Validation failed. Please review the highlighted fields.",
        mapZodFieldErrors(parsed.error.issues)
      );
    }

    const result = await params.handler(ctx, parsed.data);
    return { success: true, data: result };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return fail(err.message);
    }
    return fail(sanitizeActionErrorMessage(err));
  }
}

function sanitizeActionErrorMessage(err: unknown): string {
  if (!(err instanceof Error)) {
    return "An unexpected server error occurred.";
  }

  const name = err.name || "";
  const msg = err.message || "";

  // Never leak Prisma internals, connection strings, SQL details, or JS stack traces to clients.
  if (
    name.startsWith("PrismaClient") ||
    msg.includes("Invalid `prisma.") ||
    msg.includes("postgres://") ||
    msg.includes("postgresql://") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("\n    at ")
  ) {
    console.error("[ConnectFlow Action Error]", { name, message: msg.slice(0, 300) });
    return "A server processing error occurred. Please try again.";
  }

  return msg || "An unexpected server error occurred.";
}
