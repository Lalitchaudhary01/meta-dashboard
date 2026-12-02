import { cookies, headers } from "next/headers";
import type { z } from "zod";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { AuditActionType, AuditStatus, Prisma } from "@prisma/client";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { sha256Hex } from "@/lib/encryption";
import { hasPermission } from "@/lib/permissions";
import { checkRateLimit } from "@/lib/rate-limit";
import { fail, type ActionResult } from "@/types/api";

export const SESSION_COOKIE_NAME = "cf_session";
export const ORG_COOKIE_NAME = "cf_org_id";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface AuthSessionContext {
  sessionId: string;
  userId: string;
  userName: string;
  userEmail: string;
  organizationId: string;
  organizationName: string;
  workspaceId: string;
  workspaceName: string;
  memberId: string;
  roleIds: string[];
  roleNames: string[];
  permissions: string[];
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

function getSigningSecret(): string {
  const secret = (process.env.AUTH_SECRET ?? "").trim();
  if (secret.length < 16) {
    throw new Error(
      "AUTH_SECRET environment variable (min 16 characters) must be configured."
    );
  }
  return secret;
}

export function signSessionCookieValue(rawToken: string): string {
  const sig = createHmac("sha256", getSigningSecret())
    .update(rawToken, "utf8")
    .digest("base64url");
  return `${rawToken}.${sig}`;
}

export function verifySignedSessionCookie(cookieVal: string): string | null {
  const parts = cookieVal.split(".");
  if (parts.length !== 2) return null;
  const [rawToken, sig] = parts;
  if (!rawToken || !sig) return null;
  try {
    const expected = createHmac("sha256", getSigningSecret())
      .update(rawToken, "utf8")
      .digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }
    return rawToken;
  } catch {
    return null;
  }
}

export async function setSessionCookies(
  rawToken: string,
  organizationId: string
): Promise<void> {
  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";
  const signed = signSessionCookieValue(rawToken);

  cookieStore.set(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  cookieStore.set(ORG_COOKIE_NAME, organizationId, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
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
            where: { status: "ACTIVE" },
            include: {
              organization: {
                include: {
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

  const meta = await getRequestMeta();

  return {
    sessionId: session.id,
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    organizationId: activeMembership.organizationId,
    organizationName: activeMembership.organization.name,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    memberId: activeMembership.id,
    roleIds,
    roleNames,
    permissions,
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
    const ctx = await requireAuth(params.permission);

    if (params.rateLimitKey) {
      const limit = checkRateLimit(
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
    const message =
      err instanceof Error
        ? err.message
        : "An unexpected server error occurred.";
    return fail(message);
  }
}

