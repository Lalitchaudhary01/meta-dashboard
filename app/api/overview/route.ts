import { NextRequest, NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth";
import { loadDashboardOverviewFromDb } from "@/server/services/bootstrap.service";
import type { DateRangePreset } from "@/types/dashboard";

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const preset = (searchParams.get("preset") ?? "last_30_days") as DateRangePreset;
  const from = searchParams.get("from") ?? undefined;
  const to = searchParams.get("to") ?? undefined;

  const data = await loadDashboardOverviewFromDb(ctx.organizationId, {
    preset,
    custom: from && to ? { from, to } : undefined,
  });

  return NextResponse.json(data, { status: 200 });
}

