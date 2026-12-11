"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  assertSameOriginForMutation,
  AuthorizationError,
  getRequestMeta,
  mapZodFieldErrors,
} from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/prisma";
import { checkRateLimitDistributed } from "@/server/middleware/rate-limit";
import { fail, ok, type ActionResult } from "@/types/api";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "../schemas/auth.schema";
import {
  authenticateUserWithPassword,
  completePasswordReset,
  registerUserAndOrganization,
  requestPasswordReset,
  revokeCurrentSession,
} from "../services/auth.service";
import type {
  AuthSessionResponse,
  ForgotPasswordResponse,
} from "../types/auth.types";

export async function loginAction(
  input: unknown
): Promise<ActionResult<AuthSessionResponse>> {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  try {
    await assertSameOriginForMutation();
  } catch (err) {
    if (err instanceof AuthorizationError) return fail(err.message);
    return fail("Request origin validation failed.");
  }

  const meta = await getRequestMeta();
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Invalid sign-in details.",
      mapZodFieldErrors(parsed.error.issues)
    );
  }

  const ipRate = await checkRateLimitDistributed(`auth:login:ip:${meta.ipAddress}`, 15, 60_000);
  if (!ipRate.allowed) {
    return fail(`Too many sign-in attempts. Retry in ${ipRate.retryAfterSeconds}s.`);
  }

  const emailRate = await checkRateLimitDistributed(
    `auth:login:email:${parsed.data.email.toLowerCase()}`,
    10,
    60_000
  );
  if (!emailRate.allowed) {
    return fail(`Too many sign-in attempts. Retry in ${emailRate.retryAfterSeconds}s.`);
  }

  const outcome = await authenticateUserWithPassword(parsed.data, meta);
  if (!outcome.ok) {
    return fail(outcome.error);
  }

  revalidatePath("/dashboard");
  return ok({ organizationId: outcome.organizationId });
}

export async function registerOrganizationAction(
  input: unknown
): Promise<ActionResult<AuthSessionResponse>> {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  try {
    await assertSameOriginForMutation();
  } catch (err) {
    if (err instanceof AuthorizationError) return fail(err.message);
    return fail("Request origin validation failed.");
  }

  const meta = await getRequestMeta();
  const rate = await checkRateLimitDistributed(`auth:register:${meta.ipAddress}`, 8, 60_000);
  if (!rate.allowed) {
    return fail(`Too many registration attempts. Retry in ${rate.retryAfterSeconds}s.`);
  }

  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Validation failed. Please review the highlighted fields.",
      mapZodFieldErrors(parsed.error.issues)
    );
  }

  const outcome = await registerUserAndOrganization(parsed.data, meta);
  if (!outcome.ok) {
    return fail(outcome.error, outcome.fieldErrors);
  }

  revalidatePath("/dashboard");
  return ok({ organizationId: outcome.organizationId });
}

export async function forgotPasswordAction(
  input: unknown
): Promise<ActionResult<ForgotPasswordResponse>> {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  try {
    await assertSameOriginForMutation();
  } catch (err) {
    if (err instanceof AuthorizationError) return fail(err.message);
    return fail("Request origin validation failed.");
  }

  const meta = await getRequestMeta();
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Enter a valid email address.",
      mapZodFieldErrors(parsed.error.issues)
    );
  }

  const ipRate = await checkRateLimitDistributed(`auth:forgot:ip:${meta.ipAddress}`, 8, 60_000);
  if (!ipRate.allowed) {
    return fail(
      `Too many password reset requests. Retry in ${ipRate.retryAfterSeconds}s.`
    );
  }

  const emailRate = await checkRateLimitDistributed(
    `auth:forgot:email:${parsed.data.email.toLowerCase()}`,
    5,
    300_000
  );
  if (!emailRate.allowed) {
    return fail(
      `Too many reset requests for this email. Retry in ${emailRate.retryAfterSeconds}s.`
    );
  }

  const result = await requestPasswordReset(parsed.data, meta);
  return ok(result);
}

export async function resetPasswordAction(
  input: unknown
): Promise<ActionResult<{ reset: boolean }>> {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  try {
    await assertSameOriginForMutation();
  } catch (err) {
    if (err instanceof AuthorizationError) return fail(err.message);
    return fail("Request origin validation failed.");
  }

  const meta = await getRequestMeta();
  const rate = await checkRateLimitDistributed(`auth:reset:ip:${meta.ipAddress}`, 10, 60_000);
  if (!rate.allowed) {
    return fail(`Too many reset attempts. Retry in ${rate.retryAfterSeconds}s.`);
  }

  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Validation failed. Please review the highlighted fields.",
      mapZodFieldErrors(parsed.error.issues)
    );
  }

  const outcome = await completePasswordReset(parsed.data, meta);
  if (!outcome.ok) {
    return fail(outcome.error);
  }

  return ok({ reset: true });
}

export async function logoutAction(): Promise<void> {
  await assertSameOriginForMutation();
  await revokeCurrentSession();
  redirect("/login");
}
