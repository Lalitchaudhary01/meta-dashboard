export function isValidIanaTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function getTimeZoneOffsetMs(utcDate: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = dtf.formatToParts(utcDate);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }

  const zonedAsUtc = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    map.hour === 24 ? 0 : map.hour,
    map.minute,
    map.second
  );
  return zonedAsUtc - utcDate.getTime();
}

/**
 * Converts a local calendar date ("YYYY-MM-DD") and wall-clock time ("HH:mm")
 * in a specific IANA timezone to the exact UTC Date, accounting cleanly for DST transitions.
 */
export function localDateTimeInTimezoneToUtc(
  dateStr: string,
  timeStr: string,
  timezone: string
): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error("Invalid date format; expected YYYY-MM-DD.");
  }
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)) {
    throw new Error("Invalid time format; expected HH:mm.");
  }
  if (!isValidIanaTimezone(timezone)) {
    throw new Error(`Unsupported IANA timezone: ${timezone}`);
  }

  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute, second = 0] = timeStr.split(":").map(Number);

  const wallUtcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  // Two-pass fixed point resolves DST boundary shifts accurately
  const offset1 = getTimeZoneOffsetMs(new Date(wallUtcGuess), timezone);
  const candidate1 = wallUtcGuess - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(candidate1), timezone);
  return new Date(wallUtcGuess - offset2);
}

export function formatUtcInTimezone(
  utcDate: Date,
  timezone: string
): { date: string; time: string; display: string } {
  const safeTz = isValidIanaTimezone(timezone) ? timezone : "UTC";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(utcDate);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const date = `${map.year}-${map.month}-${map.day}`;
  const time = `${map.hour === "24" ? "00" : map.hour}:${map.minute}`;
  const display = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(utcDate);

  return { date, time, display };
}
