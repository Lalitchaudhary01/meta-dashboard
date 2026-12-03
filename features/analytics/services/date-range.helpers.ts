import {
  formatUtcInTimezone,
  isValidIanaTimezone,
  localDateTimeInTimezoneToUtc,
} from "@/features/scheduled-messages/services/timezone.helpers";
import { getAnalyticsRangeLabel } from "@/lib/utils/analytics-range";
import type { AnalyticsRangePreset } from "@/types/modules";
import { ANALYTICS_MAX_CUSTOM_DAYS } from "../constants/analytics.constants";
import type { ResolvedDateBounds } from "../types/analytics.types";

/**
 * Adds whole calendar days to a YYYY-MM-DD key purely in calendar space (DST-safe).
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function enumerateDateKeys(fromKey: string, toKey: string): string[] {
  const keys: string[] = [];
  let cursor = fromKey;
  let guard = 0;
  while (cursor <= toKey && guard <= ANALYTICS_MAX_CUSTOM_DAYS + 2) {
    keys.push(cursor);
    if (cursor === toKey) break;
    cursor = shiftDateKey(cursor, 1);
    guard += 1;
  }
  return keys;
}

/**
 * Converts a local date boundary (YYYY-MM-DD start or end of day) in an IANA timezone to UTC Date.
 */
function localEndOfDayUtc(dateKey: string, timezone: string): Date {
  const nextDayStartUtc = localDateTimeInTimezoneToUtc(
    shiftDateKey(dateKey, 1),
    "00:00",
    timezone
  );
  return new Date(nextDayStartUtc.getTime() - 1);
}

function localStartOfDayUtc(dateKey: string, timezone: string): Date {
  return localDateTimeInTimezoneToUtc(dateKey, "00:00", timezone);
}

/**
 * Resolves inclusive [fromUtc, toUtc] bounds and matching previous period [prevFromUtc, prevToUtc]
 * strictly respecting the organization's IANA timezone without double counting boundaries.
 */
export function resolveDateRangeBounds(params: {
  preset: AnalyticsRangePreset;
  custom?: { from: string; to: string };
  timezone?: string | null;
  now?: Date;
}): ResolvedDateBounds {
  const tz =
    params.timezone && isValidIanaTimezone(params.timezone)
      ? params.timezone
      : "UTC";
  const now = params.now ?? new Date();
  const todayKey = formatUtcInTimezone(now, tz).date;

  let fromDateKey = todayKey;
  let toDateKey = todayKey;

  switch (params.preset) {
    case "today": {
      fromDateKey = todayKey;
      toDateKey = todayKey;
      break;
    }
    case "yesterday": {
      const yKey = shiftDateKey(todayKey, -1);
      fromDateKey = yKey;
      toDateKey = yKey;
      break;
    }
    case "last_7_days": {
      fromDateKey = shiftDateKey(todayKey, -6);
      toDateKey = todayKey;
      break;
    }
    case "last_30_days": {
      fromDateKey = shiftDateKey(todayKey, -29);
      toDateKey = todayKey;
      break;
    }
    case "last_90_days": {
      fromDateKey = shiftDateKey(todayKey, -89);
      toDateKey = todayKey;
      break;
    }
    case "this_month": {
      fromDateKey = `${todayKey.slice(0, 7)}-01`;
      toDateKey = todayKey;
      break;
    }
    case "last_month": {
      const [y, m] = todayKey.split("-").map(Number);
      const prevMonthLastDay = new Date(Date.UTC(y, m - 1, 0, 12, 0, 0));
      const py = prevMonthLastDay.getUTCFullYear();
      const pm = String(prevMonthLastDay.getUTCMonth() + 1).padStart(2, "0");
      const lastDayNum = String(prevMonthLastDay.getUTCDate()).padStart(2, "0");
      fromDateKey = `${py}-${pm}-01`;
      toDateKey = `${py}-${pm}-${lastDayNum}`;
      break;
    }
    case "custom": {
      if (!params.custom) {
        throw new Error("Custom date range requires from and to dates.");
      }
      fromDateKey = params.custom.from;
      toDateKey = params.custom.to;
      if (fromDateKey > toDateKey) {
        throw new Error("Start date must be on or before end date.");
      }
      const span = enumerateDateKeys(fromDateKey, toDateKey).length;
      if (span > ANALYTICS_MAX_CUSTOM_DAYS) {
        throw new Error(
          `Custom date range cannot exceed ${ANALYTICS_MAX_CUSTOM_DAYS} days.`
        );
      }
      break;
    }
  }

  const fromUtc = localStartOfDayUtc(fromDateKey, tz);
  const toUtc = localEndOfDayUtc(toDateKey, tz);

  // Compute equal-length non-overlapping previous calendar window immediately preceding fromDateKey
  const dayCount = Math.max(1, enumerateDateKeys(fromDateKey, toDateKey).length);
  const prevToDateKey = shiftDateKey(fromDateKey, -1);
  const prevFromDateKey = shiftDateKey(prevToDateKey, -(dayCount - 1));
  const prevFromUtc = localStartOfDayUtc(prevFromDateKey, tz);
  const prevToUtc = localEndOfDayUtc(prevToDateKey, tz);

  return {
    preset: params.preset,
    label: getAnalyticsRangeLabel({ preset: params.preset, custom: params.custom }),
    timezone: tz,
    fromDateKey,
    toDateKey,
    fromUtc,
    toUtc,
    prevFromUtc,
    prevToUtc,
  };
}
