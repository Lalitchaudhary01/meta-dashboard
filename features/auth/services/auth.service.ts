import {
  clearSessionCookies,
  getSessionContext,
  setSessionCookies,
} from "@/lib/auth";
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "@/lib/auth/encryption";
import { clampSessionTimeoutMinutes } from "@/lib/auth/session-cookie";
import { appendAuditLog, appendSecurityEvent } from "@/server/services/audit.service";
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "../schemas/auth.schema";
import {
  consumePasswordResetAndRevokeSessions,
  createLoginSessionRecord,
  findPasswordResetRecord,
  findUserByEmail,
  findUserForLogin,
  PASSWORD_RESET_PREFIX,
  registerOrganizationWithAdmin,
  revokeUserSessionById,
  storePasswordResetToken,
} from "../repositories/auth.repository";
import type { RequestClientMeta } from "../types/auth.types";

const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function isPasswordResetTokenUsable(
  record: { identifier: string; expires: Date } | null,
  now = new Date()
): boolean {
  if (!record) return false;
  if (!record.identifier.startsWith(PASSWORD_RESET_PREFIX)) return false;
  return record.expires.getTime() > now.getTime();
}

export async function authenticateUserWithPassword(
  input: LoginInput,
  meta: RequestClientMeta
): Promise<
  | { ok: true; organizationId: string }
  | { ok: false; error: string }
> {
  const user = await findUserForLogin(input.email);

  if (
    !user ||
    !user.passwordHash ||
    !verifyPassword(input.password, user.passwordHash)
  ) {
    if (user?.memberships[0]) {
      await appendSecurityEvent({
        organizationId: user.memberships[0].organizationId,
        userId: user.id,
        category: "Login",
        title: "Failed password login attempt",
        details: `Invalid credentials supplied from ${meta.ipAddress}`,
        severity: "WARNING",
        ipAddress: meta.ipAddress,
      });
    }
    return { ok: false, error: "Invalid email or password." };
  }

  if (user.status !== "ACTIVE" || user.memberships.length === 0) {
    return {
      ok: false,
      error: "Account is inactive or has no active organization membership.",
    };
  }

  const primaryMembership = user.memberships[0];
  const timeoutMinutes = clampSessionTimeoutMinutes(
    primaryMembership.organization.securitySettings?.sessionTimeout
  );
  const rawToken = generateSecureToken("sess");
  const expiresAt = new Date(Date.now() + timeoutMinutes * 60_000);

  await createLoginSessionRecord({
    userId: user.id,
    tokenHash: sha256Hex(rawToken),
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    expiresAt,
  });

  await setSessionCookies(
    rawToken,
    primaryMembership.organizationId,
    timeoutMinutes * 60
  );

  await appendAuditLog({
    organizationId: primaryMembership.organizationId,
    userId: user.id,
    module: "Authentication",
    category: "Authentication",
    action: "LOGGED_IN",
    entityType: "UserSession",
    description: `${user.email} signed in.`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    isSecurityEvent: true,
  });

  return { ok: true, organizationId: primaryMembership.organizationId };
}

export async function registerUserAndOrganization(
  input: RegisterInput,
  meta: RequestClientMeta
): Promise<
  | { ok: true; organizationId: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> }
> {
  const emailLower = input.email.toLowerCase();
  const existing = await findUserByEmail(emailLower);
  if (existing) {
    return {
      ok: false,
      error: "An account with this email already exists.",
      fieldErrors: { email: ["This email is already registered."] },
    };
  }

  const slugBase =
    input.organizationName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "workspace";
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const rawToken = generateSecureToken("sess");
  const sessionMaxAgeSec = clampSessionTimeoutMinutes() * 60;
  const result = await registerOrganizationWithAdmin({
    name: input.name,
    organizationName: input.organizationName,
    slug,
    email: emailLower,
    passwordHash: hashPassword(input.password),
    sessionTokenHash: sha256Hex(rawToken),
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    sessionExpiresAt: new Date(Date.now() + sessionMaxAgeSec * 1000),
  });

  await setSessionCookies(rawToken, result.organizationId, sessionMaxAgeSec);

  await appendAuditLog({
    organizationId: result.organizationId,
    userId: result.userId,
    module: "Authentication",
    category: "Authentication",
    action: "CREATED",
    entityType: "Organization",
    entityId: result.organizationId,
    affectedResource: input.organizationName,
    description: `Registered account ${emailLower} and created organization "${input.organizationName}".`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    isSecurityEvent: true,
  });

  return { ok: true, organizationId: result.organizationId };
}

export async function requestPasswordReset(
  input: ForgotPasswordInput,
  meta: RequestClientMeta
): Promise<{ submitted: boolean; message: string }> {
  const emailLower = input.email.toLowerCase();
  const user = await findUserByEmail(emailLower);

  // Always return a uniform generic message to prevent email enumeration
  const genericResponse = {
    submitted: true,
    message:
      "If an account exists for that email, a password reset link has been generated and expires in 30 minutes.",
  };

  if (!user || user.status !== "ACTIVE") {
    return genericResponse;
  }

  const rawToken = generateSecureToken("rst");
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

  await storePasswordResetToken({
    userId: user.id,
    tokenHash: sha256Hex(rawToken),
    expiresAt,
  });

  if (user.memberships[0]) {
    await appendSecurityEvent({
      organizationId: user.memberships[0].organizationId,
      userId: user.id,
      category: "Password Reset",
      title: "Password reset requested",
      details: `Password reset initiated for ${user.email} from ${meta.ipAddress}`,
      severity: "INFO",
      ipAddress: meta.ipAddress,
    });
  }

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");
  const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  if (
    process.env.PASSWORD_RESET_WEBHOOK_URL &&
    (await import("@/lib/security/url-safety")).isSafePublicHttpsUrl(
      process.env.PASSWORD_RESET_WEBHOOK_URL
    )
  ) {
    void fetch(process.env.PASSWORD_RESET_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "password_reset",
        email: user.email,
        name: user.name,
        resetUrl,
        expiresAt: expiresAt.toISOString(),
      }),
    }).catch(() => {});
  } else if (process.env.NODE_ENV !== "production") {
    console.info(`[ConnectFlow Auth] Password reset URL for ${user.email}: ${resetUrl}`);
  }

  return genericResponse;
}

export async function completePasswordReset(
  input: ResetPasswordInput,
  meta: RequestClientMeta
): Promise<{ ok: true } | { ok: false; error: string }> {
  const tokenHash = sha256Hex(input.token.trim());
  const record = await findPasswordResetRecord(tokenHash);

  if (!isPasswordResetTokenUsable(record)) {
    return {
      ok: false,
      error: "This password reset link is invalid or has expired.",
    };
  }

  const userId = record!.identifier.slice(PASSWORD_RESET_PREFIX.length);
  const newHash = hashPassword(input.password);

  await consumePasswordResetAndRevokeSessions({
    userId,
    tokenHash,
    passwordHash: newHash,
  });

  const user = await findUserByEmail(
    (
      await import("@/lib/prisma").then((m) =>
        m.prisma.user.findUnique({ where: { id: userId }, select: { email: true } })
      )
    )?.email ?? ""
  );

  if (user?.memberships[0]) {
    await appendAuditLog({
      organizationId: user.memberships[0].organizationId,
      userId: user.id,
      module: "Authentication",
      category: "Security",
      action: "UPDATED",
      entityType: "User",
      entityId: user.id,
      description: `Password was reset via verification token and all prior sessions were revoked.`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      isSecurityEvent: true,
    });
  }

  return { ok: true };
}

export async function revokeCurrentSession(): Promise<void> {
  const ctx = await getSessionContext();
  if (ctx) {
    await revokeUserSessionById(ctx.sessionId);
    await appendAuditLog({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      module: "Authentication",
      category: "Authentication",
      action: "UPDATED",
      entityType: "UserSession",
      entityId: ctx.sessionId,
      description: `${ctx.userEmail} signed out.`,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      isSecurityEvent: true,
    });
  }
  await clearSessionCookies();
}

