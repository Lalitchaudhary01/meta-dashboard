import type {
  BillingUsageHistoryEntry,
  LoginHistoryRecord,
} from "@/types/settings";

export function buildUsageHistoryCsv(
  rows: readonly BillingUsageHistoryEntry[]
): string {
  const header = [
    "Date",
    "Message Category",
    "Messages Sent (Demo)",
    "Delivered (Demo)",
    "Estimated Cost USD (Illustrative)",
    "Status",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = rows.map((row) =>
    [
      esc(row.date),
      esc(row.category),
      String(row.messagesSent),
      String(row.delivered),
      row.estimatedCostUsd.toFixed(2),
      esc(row.status),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}

export function buildLoginHistoryCsv(
  rows: readonly LoginHistoryRecord[]
): string {
  const header = [
    "Date & Time",
    "Device",
    "IP Address (Demo)",
    "Location",
    "Status",
  ].join(",");

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = rows.map((row) =>
    [
      esc(row.timestamp),
      esc(row.device),
      esc(row.ipAddress),
      esc(row.location),
      esc(row.status),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Empty" | "Weak" | "Fair" | "Good" | "Strong";
  hasMinLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
}

export function evaluatePasswordStrength(
  password: string
): PasswordStrengthResult {
  const hasMinLength = password.length >= 10;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (!password) {
    return {
      score: 0,
      label: "Empty",
      hasMinLength,
      hasUppercase,
      hasLowercase,
      hasNumber,
      hasSymbol,
    };
  }

  let points = 0;
  if (password.length >= 8) points++;
  if (hasMinLength) points++;
  if (hasUppercase && hasLowercase) points++;
  if (hasNumber) points++;
  if (hasSymbol) points++;

  if (points <= 1) {
    return {
      score: 1,
      label: "Weak",
      hasMinLength,
      hasUppercase,
      hasLowercase,
      hasNumber,
      hasSymbol,
    };
  }
  if (points === 2 || points === 3) {
    return {
      score: 2,
      label: "Fair",
      hasMinLength,
      hasUppercase,
      hasLowercase,
      hasNumber,
      hasSymbol,
    };
  }
  if (points === 4) {
    return {
      score: 3,
      label: "Good",
      hasMinLength,
      hasUppercase,
      hasLowercase,
      hasNumber,
      hasSymbol,
    };
  }
  return {
    score: 4,
    label: "Strong",
    hasMinLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSymbol,
  };
}

