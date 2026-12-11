import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getSessionContext } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { checkRateLimitDistributed } from "@/server/middleware/rate-limit";
import { loadDashboardOverviewFromDb } from "@/server/services/bootstrap.service";

const overviewQuerySchema = z.object({
  preset: z
    .enum([
      "today",
      "last_7_days",
      "last_30_days",
      "this_month",
      "custom",
    ])
    .default("last_30_days"),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(ctx.permissions, "dashboard.overview.view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rate = await checkRateLimitDistributed(
    `api:overview:${ctx.organizationId}:${ctx.userId}`,
    90,
    60_000
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = overviewQuerySchema.safeParse({
    preset: searchParams.get("preset") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid overview query parameters" },
      { status: 400 }
    );
  }

  try {
    const data = await loadDashboardOverviewFromDb(ctx.organizationId, {
      preset: parsed.data.preset,
      custom:
        parsed.data.from && parsed.data.to
          ? { from: parsed.data.from, to: parsed.data.to }
          : undefined,
    });

    return NextResponse.json(data, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to load dashboard overview metrics." },
      { status: 500 }
    );
  }
}
