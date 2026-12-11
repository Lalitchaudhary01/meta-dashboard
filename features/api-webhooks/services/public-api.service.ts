import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import type { AuthSessionContext } from "@/lib/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import {
  assertCanUseApi,
  getActiveSubscriptionAndEntitlement,
  PlanLimitExceededError,
  recordUsageEventIdempotent,
} from "@/features/billing/services/usage-enforcement.service";
import { checkRateLimitDistributed } from "@/server/middleware/rate-limit";
import { recordApiKeyHitAndRequestLog } from "../repositories/api-key.repository";
import {
  authenticateBearerApiKey,
  type VerifiedApiKeyAuthContext,
} from "./api-key.service";
import type { ConnectFlowApiScope } from "../constants/webhook-events";

const MAX_PUBLIC_API_BODY_BYTES = 256 * 1024; // 256 KB
const API_KEY_RATE_LIMIT_PER_MIN = 120;
const ORG_API_RATE_LIMIT_PER_MIN = 600;

export interface PublicApiHandlerContext {
  requestId: string;
  auth: VerifiedApiKeyAuthContext;
  sessionContext: AuthSessionContext;
  body?: unknown;
}

export function apiJsonError(params: {
  requestId: string;
  status: number;
  code: string;
  message: string;
  details?: Record<string, string[]>;
  headers?: Record<string, string>;
}): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: params.code,
        message: params.message,
        ...(params.details ? { details: params.details } : {}),
      },
      requestId: params.requestId,
    },
    {
      status: params.status,
      headers: {
        "X-Request-Id": params.requestId,
        "Cache-Control": "no-store",
        ...(params.headers ?? {}),
      },
    }
  );
}

export function apiJsonSuccess(params: {
  requestId: string;
  data: unknown;
  status?: number;
  meta?: Record<string, unknown>;
  headers?: Record<string, string>;
}): NextResponse {
  return NextResponse.json(
    {
      data: params.data,
      ...(params.meta ? { meta: params.meta } : {}),
      requestId: params.requestId,
    },
    {
      status: params.status ?? 200,
      headers: {
        "X-Request-Id": params.requestId,
        "Cache-Control": "no-store",
        ...(params.headers ?? {}),
      },
    }
  );
}

function extractBearerToken(request: NextRequest): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

function sanitizePublicApiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  if (err instanceof PlanLimitExceededError) {
    return {
      status: 429,
      code: "PLAN_LIMIT_EXCEEDED",
      message: err.message,
    };
  }
  if (!(err instanceof Error)) {
    return {
      status: 500,
      code: "INTERNAL_ERROR",
      message: "An internal error occurred.",
    };
  }

  const name = err.name || "";
  const msg = err.message || "";

  if (
    name.startsWith("PrismaClient") ||
    msg.includes("Invalid `prisma.") ||
    msg.includes("postgres://") ||
    msg.includes("postgresql://") ||
    msg.includes("\n    at ")
  ) {
    return {
      status: 500,
      code: "INTERNAL_ERROR",
      message: "An unexpected database processing error occurred.",
    };
  }

  const lower = msg.toLowerCase();
  if (lower.includes("not found")) {
    return { status: 404, code: "NOT_FOUND", message: msg };
  }
  if (lower.includes("already exists") || lower.includes("duplicate")) {
    return { status: 409, code: "CONFLICT", message: msg };
  }
  if (lower.includes("24-hour") || lower.includes("not approved") || lower.includes("invalid") || lower.includes("required")) {
    return { status: 422, code: "UNPROCESSABLE_ENTITY", message: msg };
  }

  return {
    status: 400,
    code: "BAD_REQUEST",
    message: msg || "Request could not be completed.",
  };
}

/**
 * Shared REST `/api/v1/*` request lifecycle wrapper:
 * Bearer auth -> scope RBAC -> billing API entitlement & quota -> rate limit ->
 * payload limit & safe JSON -> execution -> ApiKey usage & ApiRequestLog persistence.
 */
export async function handlePublicApiRequest(params: {
  request: NextRequest;
  requiredScope: ConnectFlowApiScope;
  endpointLabel: string;
  parseJsonBody?: boolean;
  handler: (ctx: PublicApiHandlerContext) => Promise<NextResponse>;
}): Promise<NextResponse> {
  const startedMs = Date.now();
  const requestId = `req_${randomUUID().replace(/-/g, "").slice(0, 16)}`;

  if (!isDatabaseConfigured()) {
    return apiJsonError({
      requestId,
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Service database is not configured.",
    });
  }

  const rawToken = extractBearerToken(params.request);
  if (!rawToken) {
    return apiJsonError({
      requestId,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Provide an Authorization: Bearer <api_key> header.",
    });
  }

  const authResult = await authenticateBearerApiKey(rawToken);
  if (!authResult.ok) {
    return apiJsonError({
      requestId,
      status: authResult.status,
      code: authResult.code,
      message: authResult.message,
    });
  }

  const auth = authResult.context;

  const finalizeLog = (statusCode: number, errorDetails?: string | null) => {
    void recordApiKeyHitAndRequestLog({
      organizationId: auth.organizationId,
      apiKeyId: auth.apiKeyId,
      requestId,
      method: params.request.method,
      endpoint: params.endpointLabel,
      statusCode,
      durationMs: Math.max(1, Date.now() - startedMs),
      errorDetails: errorDetails ?? null,
    }).catch(() => {});
  };

  if (!auth.scopes.includes(params.requiredScope)) {
    finalizeLog(403, `Missing required scope ${params.requiredScope}`);
    return apiJsonError({
      requestId,
      status: 403,
      code: "INSUFFICIENT_SCOPE",
      message: `API key lacks required scope: ${params.requiredScope}`,
    });
  }

  const [keyRate, orgRate] = await Promise.all([
    checkRateLimitDistributed(
      `api:v1:key:${auth.apiKeyId}`,
      API_KEY_RATE_LIMIT_PER_MIN,
      60_000
    ),
    checkRateLimitDistributed(
      `api:v1:org:${auth.organizationId}`,
      ORG_API_RATE_LIMIT_PER_MIN,
      60_000
    ),
  ]);

  const rateHeaders: Record<string, string> = {
    "X-RateLimit-Limit": String(API_KEY_RATE_LIMIT_PER_MIN),
    "X-RateLimit-Remaining": String(Math.min(keyRate.remaining, orgRate.remaining)),
  };

  if (!keyRate.allowed || !orgRate.allowed) {
    const retryAfter = Math.max(keyRate.retryAfterSeconds, orgRate.retryAfterSeconds);
    finalizeLog(429, "Rate limit exceeded");
    return apiJsonError({
      requestId,
      status: 429,
      code: "RATE_LIMIT_EXCEEDED",
      message: `API rate limit exceeded. Retry in ${retryAfter}s.`,
      headers: {
        ...rateHeaders,
        "Retry-After": String(retryAfter),
      },
    });
  }

  try {
    await assertCanUseApi(auth.organizationId);
  } catch (err) {
    const safe = sanitizePublicApiError(err);
    finalizeLog(safe.status, safe.message);
    return apiJsonError({
      requestId,
      status: 403,
      code: safe.code,
      message: safe.message,
      headers: rateHeaders,
    });
  }

  let parsedBody: unknown = undefined;
  if (params.parseJsonBody) {
    const contentLength = Number(params.request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > MAX_PUBLIC_API_BODY_BYTES) {
      finalizeLog(413, "Payload too large");
      return apiJsonError({
        requestId,
        status: 413,
        code: "PAYLOAD_TOO_LARGE",
        message: "JSON request body must not exceed 256 KB.",
        headers: rateHeaders,
      });
    }

    const rawText = await params.request.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_PUBLIC_API_BODY_BYTES) {
      finalizeLog(413, "Payload too large");
      return apiJsonError({
        requestId,
        status: 413,
        code: "PAYLOAD_TOO_LARGE",
        message: "JSON request body must not exceed 256 KB.",
        headers: rateHeaders,
      });
    }

    if (!rawText.trim()) {
      finalizeLog(400, "Empty JSON request body");
      return apiJsonError({
        requestId,
        status: 400,
        code: "INVALID_JSON",
        message: "Request body cannot be empty JSON.",
        headers: rateHeaders,
      });
    }

    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      finalizeLog(400, "Malformed JSON payload");
      return apiJsonError({
        requestId,
        status: 400,
        code: "MALFORMED_JSON",
        message: "Request body is not valid JSON.",
        headers: rateHeaders,
      });
    }
  }

  const [keyRow, orgWorkspace] = await Promise.all([
    prisma.apiKey.findUnique({
      where: { id: auth.apiKeyId },
      select: {
        createdById: true,
        createdBy: { select: { name: true, email: true } },
      },
    }),
    prisma.workspace.findFirst({
      where: { organizationId: auth.organizationId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  let actorUserId = keyRow?.createdById ?? null;
  let actorUserName = keyRow?.createdBy?.name ?? "API Key Actor";
  let actorUserEmail = keyRow?.createdBy?.email ?? "api@connectflow.local";

  if (!actorUserId) {
    const fallbackMember = await prisma.organizationMember.findFirst({
      where: { organizationId: auth.organizationId, status: "ACTIVE" },
      orderBy: { joinedAt: "asc" },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (fallbackMember) {
      actorUserId = fallbackMember.user.id;
      actorUserName = fallbackMember.user.name;
      actorUserEmail = fallbackMember.user.email;
    }
  }

  const ipAddress =
    params.request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";

  const sessionContext: AuthSessionContext = {
    sessionId: `apikey:${auth.apiKeyId}`,
    userId: actorUserId ?? auth.organizationId,
    userName: `${actorUserName} (${auth.keyPrefix})`,
    userEmail: actorUserEmail,
    organizationId: auth.organizationId,
    organizationName: auth.organizationName,
    organizationSlug: auth.organizationSlug,
    workspaceId: orgWorkspace?.id ?? auth.organizationId,
    workspaceName: orgWorkspace?.name ?? "Default Workspace",
    memberId: auth.apiKeyId,
    roleIds: [],
    roleNames: ["API_KEY"],
    permissions: auth.syntheticSessionPermissions,
    memberships: [],
    ipAddress,
    userAgent: params.request.headers.get("user-agent") ?? "ConnectFlow-API/1.0",
  };

  try {
    const sub = await getActiveSubscriptionAndEntitlement(auth.organizationId);
    const response = await params.handler({
      requestId,
      auth,
      sessionContext,
      body: parsedBody,
    });

    for (const [k, v] of Object.entries(rateHeaders)) {
      response.headers.set(k, v);
    }
    response.headers.set("X-Request-Id", requestId);

    void recordUsageEventIdempotent({
      organizationId: auth.organizationId,
      metric: "API_REQUESTS",
      quantity: 1,
      idempotencyKey: `apireq:${requestId}`,
      limitForAlert: sub.plan.monthlyApiLimit,
    }).catch(() => {});

    finalizeLog(response.status, response.status >= 400 ? `HTTP ${response.status}` : null);
    return response;
  } catch (err) {
    const safe = sanitizePublicApiError(err);
    finalizeLog(safe.status, safe.message);
    return apiJsonError({
      requestId,
      status: safe.status,
      code: safe.code,
      message: safe.message,
      headers: rateHeaders,
    });
  }
}
