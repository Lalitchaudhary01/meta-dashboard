"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { FormModal } from "@/components/shared/form-modal";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { triggerCsvDownload } from "@/lib/utils";
import {
  parseCsvText,
  validateCsvImportRows,
  type CsvColumnMapping,
} from "../services/contact.client.service";
import { cn } from "@/lib/utils";
import type { Contact, CsvImportParsedRow } from "@/types/crm";

const SAMPLE_CSV = `Full Name,Country Code,Phone,Email,Company,City,Country,Tags
Meera Krishnan,+91,9845012345,meera@karmatech.in,Karma Tech,Chennai,India,VIP;Enterprise
Lucas Meyer,+44,7700900881,lucas@nordicship.co.uk,Nordic Ship,London,United Kingdom,Shopify
Ananya Kapoor,+91,9820411290,ananya.kapoor@velvetretail.in,Velvet Retail,Mumbai,India,VIP
Invalid Record,+1,123,bad-row@test.com,Test Co,Austin,United States,Trial`;

const STEP_LABELS = [
  "1. Upload",
  "2. Preview",
  "3. Map Columns",
  "4. Validate",
  "5. Duplicates",
  "6. Confirm",
] as const;

interface ContactImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingContacts: readonly Contact[];
  onConfirmImport: (contactsToCreate: Omit<Contact, "id">[]) => void;
}

export function ContactImportModal({
  open,
  onOpenChange,
  existingContacts,
  onConfirmImport,
}: ContactImportModalProps) {
  const [step, setStep] = useState(1);
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<CsvImportParsedRow[]>([]);
  const [consentAcknowledged, setConsentAcknowledged] = useState(false);
  const [importProgress, setImportProgress] = useState(0);

  const [mapping, setMapping] = useState<CsvColumnMapping>({
    name: "",
    countryCode: "",
    phone: "",
    email: "",
    company: "",
    city: "",
    country: "",
    tags: "",
  });

  function loadCsvContent(text: string, sourceFileName: string) {
    const result = parseCsvText(text);
    setFileName(sourceFileName);
    setHeaders(result.headers);
    setParsedRows(result.rows);

    const findHeader = (keywords: string[]) =>
      result.headers.find((h) =>
        keywords.some((kw) => h.toLowerCase().includes(kw))
      ) ?? "";

    setMapping({
      name: findHeader(["name", "full"]),
      countryCode: findHeader(["code", "dial"]),
      phone: findHeader(["phone", "mobile", "whatsapp"]),
      email: findHeader(["email", "mail"]),
      company: findHeader(["company", "org"]),
      city: findHeader(["city"]),
      country: findHeader(["country"]),
      tags: findHeader(["tag", "label"]),
    });
    setImportProgress(0);
    setStep(2);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        loadCsvContent(reader.result, file.name);
      }
    };
    reader.readAsText(file);
  }

  const validatedRows = useMemo(
    () => validateCsvImportRows(parsedRows, mapping, existingContacts),
    [parsedRows, mapping, existingContacts]
  );

  const validRows = validatedRows.filter((r) => r.status === "valid");
  const invalidRows = validatedRows.filter((r) => r.status === "invalid");
  const duplicateRows = validatedRows.filter((r) => r.status === "duplicate");

  function handleDownloadErrorReport() {
    const problemRows = [...invalidRows, ...duplicateRows];
    const header = "Row,Name,Phone,Status,Reason";
    const lines = problemRows.map(
      (r) =>
        `${r.rowIndex},"${r.name}","${r.countryCode} ${r.phone}",${r.status},"${r.reason ?? ""}"`
    );
    triggerCsvDownload("contact-import-issues.csv", [header, ...lines].join("\n"));
  }

  function handleExecuteImport() {
    setImportProgress(45);
    const today = "2026-12-02";
    const batch: Omit<Contact, "id">[] = validRows.map((row) => ({
      name: row.name,
      countryCode: row.countryCode,
      phone: row.phone,
      email: row.email,
      company: row.company,
      city: row.city,
      country: row.country,
      tags: row.tags,
      groupIds: [],
      // Contact Safety: never assume marketing consent from CSV import alone.
      optInStatus: "pending",
      optInSource: `CSV Import (${fileName || "Uploaded file"})`,
      optInUpdatedAt: today,
      leadStatus: "new",
      createdAt: today,
      lastInteractionAt: today,
      notes: [],
      activities: [
        {
          id: `act-imp-${row.rowIndex}`,
          title: "Imported via CSV",
          description: "Added with Pending opt-in status.",
          timestamp: "Just now",
          type: "opt_in",
        },
      ],
    }));

    setImportProgress(100);
    onConfirmImport(batch);
    onOpenChange(false);
    setStep(1);
    setConsentAcknowledged(false);
  }

  return (
    <FormModal
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setStep(1);
          setImportProgress(0);
        }
      }}
      title="Import Contacts"
      description="Multi-step CSV import with phone validation, duplicate detection, and WhatsApp opt-in safety."
      maxWidthClass="max-w-3xl"
    >
      {/* Stepper */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {STEP_LABELS.map((label, idx) => {
          const stepNum = idx + 1;
          const active = step === stepNum;
          const completed = step > stepNum;
          return (
            <span
              key={label}
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-medium",
                active
                  ? "bg-primary text-primary-foreground"
                  : completed
                    ? "bg-primary-light text-primary-light-foreground"
                    : "bg-secondary text-muted-foreground"
              )}
            >
              {label}
            </span>
          );
        })}
      </div>

      {/* Step 1: Upload */}
      {step === 1 ? (
        <div className="space-y-4 py-2">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background/60 px-6 py-10 text-center transition-colors hover:border-primary/50">
            <Upload className="mb-2.5 h-6 w-6 text-primary" />
            <span className="text-sm font-medium text-foreground">
              Click to upload a CSV contact sheet
            </span>
            <span className="mt-1 text-xs text-muted-foreground">
              Supports .csv files (or load our sample dataset below to test the pipeline)
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/40 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              <span>Want to preview validation & duplicate checks?</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadCsvContent(SAMPLE_CSV, "sample-contacts.csv")}
            >
              Load Sample CSV
            </Button>
          </div>
        </div>
      ) : null}

      {/* Step 2: Preview */}
      {step === 2 ? (
        <div className="space-y-3 py-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              File: <strong className="text-foreground">{fileName}</strong>
            </span>
            <span className="text-muted-foreground">
              {parsedRows.length} rows detected
            </span>
          </div>

          <div className="max-h-60 overflow-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background">
                  {headers.map((h) => (
                    <th key={h} className="px-3 py-2 font-medium text-tertiary">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {parsedRows.slice(0, 6).map((row) => (
                  <tr key={row.rowIndex}>
                    {headers.map((h) => (
                      <td key={h} className="px-3 py-2 text-foreground whitespace-nowrap">
                        {row.raw[h] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Step 3: Map Columns */}
      {step === 3 ? (
        <div className="grid grid-cols-1 gap-3 py-2 sm:grid-cols-2">
          {(
            [
              ["name", "Full Name *"],
              ["countryCode", "Country Code"],
              ["phone", "Phone Number *"],
              ["email", "Email"],
              ["company", "Company"],
              ["city", "City"],
              ["country", "Country"],
              ["tags", "Tags"],
            ] as const
          ).map(([fieldKey, label]) => (
            <div key={fieldKey} className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {label}
              </label>
              <Select
                value={mapping[fieldKey]}
                onChange={(e) =>
                  setMapping((prev) => ({
                    ...prev,
                    [fieldKey]: e.target.value,
                  }))
                }
                className="h-8 text-xs"
              >
                <option value="">-- Ignore column --</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </div>
      ) : null}

      {/* Step 4: Validate & Step 5: Duplicates */}
      {step === 4 || step === 5 ? (
        <div className="space-y-3 py-2">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Total records</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {validatedRows.length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Valid records</p>
              <p className="mt-1 text-lg font-semibold text-primary tabular-nums">
                {validRows.length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Invalid records</p>
              <p className="mt-1 text-lg font-semibold text-danger tabular-nums">
                {invalidRows.length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Duplicate records</p>
              <p className="mt-1 text-lg font-semibold text-warning tabular-nums">
                {duplicateRows.length}
              </p>
            </div>
          </div>

          <div className="max-h-56 overflow-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background text-tertiary">
                  <th className="px-3 py-2 font-medium">Row</th>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Phone</th>
                  <th className="px-3 py-2 font-medium">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {validatedRows
                  .filter((r) =>
                    step === 5 ? r.status === "duplicate" || r.status === "valid" : true
                  )
                  .map((r) => (
                    <tr key={r.rowIndex}>
                      <td className="px-3 py-2 text-tertiary tabular-nums">
                        #{r.rowIndex}
                      </td>
                      <td className="px-3 py-2 font-medium text-foreground">
                        {r.name}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {r.countryCode} {r.phone}
                      </td>
                      <td className="px-3 py-2">
                        {r.status === "valid" ? (
                          <StatusBadge label="Valid" tone="success" />
                        ) : r.status === "duplicate" ? (
                          <StatusBadge
                            label={r.reason ?? "Duplicate"}
                            tone="warning"
                          />
                        ) : (
                          <StatusBadge
                            label={r.reason ?? "Invalid"}
                            tone="danger"
                          />
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {invalidRows.length + duplicateRows.length > 0 ? (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadErrorReport}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Download Error Report
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Step 6: Confirmation */}
      {step === 6 ? (
        <div className="space-y-4 py-2">
          <div className="rounded-lg border border-border bg-background/70 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              <span>Ready to import {validRows.length} valid contact(s)</span>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              {invalidRows.length} invalid and {duplicateRows.length} duplicate
              record(s) will be automatically skipped.
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200/70 bg-warning-soft/50 p-3.5 text-xs dark:border-amber-900/50">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div className="space-y-2">
              <p className="font-medium text-foreground">
                WhatsApp Consent Safety Policy
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Imported contacts are stored with{" "}
                <strong>Pending Consent</strong> opt-in status. Importing a
                phone number does not grant WhatsApp marketing permission.
              </p>
              <label className="flex items-center gap-2 font-medium text-foreground cursor-pointer">
                <Checkbox
                  checked={consentAcknowledged}
                  onCheckedChange={setConsentAcknowledged}
                  ariaLabel="Confirm contact import safety policy"
                />
                <span>I confirm imported contacts will only be messaged with verified opt-in.</span>
              </label>
            </div>
          </div>

          {importProgress > 0 ? (
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>Import progress</span>
                <span className="tabular-nums">{importProgress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${importProgress}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          Back
        </Button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          {step < 6 ? (
            <Button
              type="button"
              size="sm"
              disabled={step === 1 && parsedRows.length === 0}
              onClick={() => setStep((s) => Math.min(6, s + 1))}
            >
              Continue
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={validRows.length === 0 || !consentAcknowledged}
              onClick={handleExecuteImport}
            >
              Import {validRows.length} Contact(s)
            </Button>
          )}
        </div>
      </div>
    </FormModal>
  );
}

