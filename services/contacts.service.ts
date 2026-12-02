import type {
  Contact,
  CsvImportParsedRow,
  CsvImportValidatedRow,
  OptInStatus,
} from "@/types/crm";

export function formatFullPhone(countryCode: string, phone: string): string {
  const cleanCode = countryCode.startsWith("+") ? countryCode : `+${countryCode}`;
  return `${cleanCode} ${phone.replace(/\s+/g, "")}`;
}

export function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function isValidPhoneNumber(countryCode: string, phone: string): boolean {
  const codeOk = /^\+\d{1,4}$/.test(countryCode.trim());
  const digits = normalizeDigits(phone);
  return codeOk && digits.length >= 7 && digits.length <= 15;
}

export const OPT_IN_LABEL: Record<OptInStatus, string> = {
  opted_in: "Opted In",
  pending: "Pending",
  opted_out: "Opted Out",
};

export interface ContactFilterOptions {
  search: string;
  optInFilter: "all" | OptInStatus;
  groupFilter: string;
  tagFilter: string;
}

export type ContactSortKey = "name" | "company" | "createdAt" | "lastInteractionAt";

export function filterAndSortContacts(
  contacts: readonly Contact[],
  filters: ContactFilterOptions,
  sortKey: ContactSortKey,
  sortDir: "asc" | "desc"
): Contact[] {
  const q = filters.search.trim().toLowerCase();

  const filtered = contacts.filter((contact) => {
    if (filters.optInFilter !== "all" && contact.optInStatus !== filters.optInFilter) {
      return false;
    }
    if (
      filters.groupFilter !== "all" &&
      !contact.groupIds.includes(filters.groupFilter)
    ) {
      return false;
    }
    if (
      filters.tagFilter !== "all" &&
      !contact.tags.some((t) => t.toLowerCase() === filters.tagFilter.toLowerCase())
    ) {
      return false;
    }
    if (!q) return true;

    const fullPhone = formatFullPhone(contact.countryCode, contact.phone).toLowerCase();
    return (
      contact.name.toLowerCase().includes(q) ||
      contact.phone.toLowerCase().includes(q) ||
      fullPhone.includes(q) ||
      contact.email.toLowerCase().includes(q) ||
      contact.company.toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    const valA = a[sortKey].toLowerCase();
    const valB = b[sortKey].toLowerCase();
    const cmp = valA.localeCompare(valB);
    return sortDir === "asc" ? cmp : -cmp;
  });
}

export function parseCsvText(csvText: string): {
  headers: string[];
  rows: CsvImportParsedRow[];
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const splitLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitLine(lines[0]);
  const rows: CsvImportParsedRow[] = lines.slice(1).map((line, index) => {
    const values = splitLine(line);
    const raw: Record<string, string> = {};
    headers.forEach((header, colIdx) => {
      raw[header] = values[colIdx] ?? "";
    });
    return { rowIndex: index + 2, raw };
  });

  return { headers, rows };
}

export interface CsvColumnMapping {
  name: string;
  countryCode: string;
  phone: string;
  email: string;
  company: string;
  city: string;
  country: string;
  tags: string;
}

export function validateCsvImportRows(
  rows: readonly CsvImportParsedRow[],
  mapping: CsvColumnMapping,
  existingContacts: readonly Contact[]
): CsvImportValidatedRow[] {
  const existingPhones = new Set(
    existingContacts.map((c) => normalizeDigits(`${c.countryCode}${c.phone}`))
  );
  const seenInBatch = new Set<string>();

  return rows.map((row) => {
    const name = (row.raw[mapping.name] ?? "").trim();
    const rawCode = (row.raw[mapping.countryCode] ?? "+1").trim() || "+1";
    const countryCode = rawCode.startsWith("+") ? rawCode : `+${rawCode}`;
    const phone = (row.raw[mapping.phone] ?? "").trim();
    const email = (row.raw[mapping.email] ?? "").trim();
    const company = (row.raw[mapping.company] ?? "").trim();
    const city = (row.raw[mapping.city] ?? "").trim();
    const country = (row.raw[mapping.country] ?? "").trim();
    const tagsRaw = (row.raw[mapping.tags] ?? "").trim();
    const tags = tagsRaw
      ? tagsRaw
          .split(/[;|]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const normalizedFull = normalizeDigits(`${countryCode}${phone}`);

    if (!name || name.length < 2) {
      return {
        rowIndex: row.rowIndex,
        name: name || "(Missing name)",
        countryCode,
        phone,
        email,
        company,
        city,
        country,
        tags,
        status: "invalid",
        reason: "Missing or invalid full name",
      };
    }

    if (!isValidPhoneNumber(countryCode, phone)) {
      return {
        rowIndex: row.rowIndex,
        name,
        countryCode,
        phone,
        email,
        company,
        city,
        country,
        tags,
        status: "invalid",
        reason: "Invalid phone number or country code",
      };
    }

    if (existingPhones.has(normalizedFull) || seenInBatch.has(normalizedFull)) {
      return {
        rowIndex: row.rowIndex,
        name,
        countryCode,
        phone,
        email,
        company,
        city,
        country,
        tags,
        status: "duplicate",
        reason: existingPhones.has(normalizedFull)
          ? "Phone already exists in directory"
          : "Duplicate phone inside CSV file",
      };
    }

    seenInBatch.add(normalizedFull);

    return {
      rowIndex: row.rowIndex,
      name,
      countryCode,
      phone,
      email,
      company,
      city,
      country,
      tags,
      status: "valid",
    };
  });
}

export function buildContactsCsv(contacts: readonly Contact[]): string {
  const header = [
    "Name",
    "Country Code",
    "Phone",
    "Email",
    "Company",
    "City",
    "Country",
    "Tags",
    "WhatsApp Opt-in Status",
    "Created Date",
  ].join(",");

  const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const lines = contacts.map((c) =>
    [
      escapeCell(c.name),
      escapeCell(c.countryCode),
      escapeCell(c.phone),
      escapeCell(c.email),
      escapeCell(c.company),
      escapeCell(c.city),
      escapeCell(c.country),
      escapeCell(c.tags.join("; ")),
      escapeCell(OPT_IN_LABEL[c.optInStatus]),
      escapeCell(c.createdAt),
    ].join(",")
  );

  return [header, ...lines].join("\n");
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

