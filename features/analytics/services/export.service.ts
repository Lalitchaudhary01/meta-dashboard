import type { ReportTableColumnDTO } from "../types/analytics.types";

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) before quoting CSV cells.
 */
export function sanitizeSpreadsheetCell(value: string | number | null): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  if (/^[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

export function generateCsvExport(
  columns: readonly ReportTableColumnDTO[],
  rows: readonly Record<string, string | number | null>[]
): string {
  const escapeCsv = (cell: string) => `"${cell.replace(/"/g, '""')}"`;
  const headerLine = columns.map((c) => escapeCsv(c.label)).join(",");
  const dataLines = rows.map((row) =>
    columns
      .map((c) => escapeCsv(sanitizeSpreadsheetCell(row[c.key] ?? "")))
      .join(",")
  );
  // UTF-8 BOM ensures Excel opens UTF-8 characters properly
  return "\uFEFF" + [headerLine, ...dataLines].join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates Excel-compatible SpreadsheetML (.xls) XML without requiring third-party libraries.
 */
export function generateExcelXmlExport(
  sheetName: string,
  columns: readonly ReportTableColumnDTO[],
  rows: readonly Record<string, string | number | null>[]
): string {
  const safeSheet = escapeXml(sheetName.slice(0, 31) || "Report");

  const headerCells = columns
    .map(
      (col) =>
        `<Cell><Data ss:Type="String">${escapeXml(col.label)}</Data></Cell>`
    )
    .join("");

  const bodyRows = rows
    .map((row) => {
      const cells = columns
        .map((col) => {
          const val = row[col.key] ?? "";
          if (typeof val === "number" && Number.isFinite(val)) {
            return `<Cell><Data ss:Type="Number">${val}</Data></Cell>`;
          }
          const safe = escapeXml(sanitizeSpreadsheetCell(val));
          return `<Cell><Data ss:Type="String">${safe}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${safeSheet}">
  <Table>
   <Row>${headerCells}</Row>
   ${bodyRows}
  </Table>
 </Worksheet>
</Workbook>`;
}
