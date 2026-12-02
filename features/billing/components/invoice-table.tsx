"use client";

import { useMemo, useState } from "react";
import { FileText, Info } from "lucide-react";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  BillingSampleInvoice,
  SampleInvoiceStatus,
} from "@/types/settings";

interface InvoiceTableProps {
  invoices: readonly BillingSampleInvoice[];
}

function invoiceTone(
  status: SampleInvoiceStatus
): "success" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "Paid":
      return "success";
    case "Pending":
      return "warning";
    case "Overdue":
      return "danger";
    case "Draft":
      return "neutral";
  }
}

export function InvoiceTable({ invoices }: InvoiceTableProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeInvoice = useMemo(
    () => invoices.find((inv) => inv.id === activeId) ?? null,
    [invoices, activeId]
  );

  const columns: DataTableColumn<BillingSampleInvoice>[] = [
    {
      id: "invoiceNumber",
      header: "Invoice Number",
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-medium text-foreground">
            {row.invoiceNumber}
          </span>
          <Badge variant="outline" className="text-[10px]">
            Sample
          </Badge>
        </div>
      ),
    },
    {
      id: "billingPeriod",
      header: "Billing Period",
      render: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.billingPeriod}
        </span>
      ),
    },
    {
      id: "amountUsd",
      header: "Amount",
      align: "right",
      render: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          ${row.amountUsd.toFixed(2)}
        </span>
      ),
    },
    {
      id: "issueDate",
      header: "Issue Date",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.issueDate}</span>,
    },
    {
      id: "dueDate",
      header: "Due Date",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.dueDate}</span>,
    },
    {
      id: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={invoiceTone(row.status)}
          withDot
        />
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={(e) => {
            e.stopPropagation();
            setActiveId(row.id);
          }}
        >
          View Sample
        </Button>
      ),
    },
  ];

  return (
    <>
      <SettingsSectionCard
        title="Invoice History (Sample Previews)"
        description="Illustrative sample statements showing invoice layouts before billing integration."
        headerRight={
          <Badge variant="outline" className="text-[10px]">
            Sample Statements Only
          </Badge>
        }
      >
        <DataTable
          rows={[...invoices]}
          columns={columns}
          getRowId={(row) => row.id}
          onRowClick={(row) => setActiveId(row.id)}
          ariaLabel="Sample invoice history table"
        />
      </SettingsSectionCard>

      <SideDrawer
        open={Boolean(activeInvoice)}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
        title={activeInvoice?.invoiceNumber ?? "Sample Invoice"}
        subtitle={activeInvoice?.billingPeriod}
        widthClass="w-full max-w-md"
      >
        {activeInvoice ? (
          <div className="space-y-5 text-xs">
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-[11px] text-muted-foreground">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span>
                This is a sample statement preview. No payment has been
                processed and no real invoice was issued.
              </span>
            </div>

            <div className="flex items-center justify-between">
              <StatusBadge
                label={activeInvoice.status}
                tone={invoiceTone(activeInvoice.status)}
                withDot
              />
              <span className="text-base font-semibold tabular-nums text-foreground">
                ${activeInvoice.amountUsd.toFixed(2)} est.
              </span>
            </div>

            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Billing Period</span>
                <span className="font-medium text-foreground">
                  {activeInvoice.billingPeriod}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Issue Date</span>
                <span className="font-medium text-foreground">
                  {activeInvoice.issueDate}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Due Date</span>
                <span className="font-medium text-foreground">
                  {activeInvoice.dueDate}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="flex items-center gap-1.5 font-semibold text-foreground">
                <FileText className="h-3.5 w-3.5 text-primary" />
                Illustrative Line Items
              </h4>
              <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {activeInvoice.lineItems.map((item) => (
                  <div
                    key={item.description}
                    className="flex items-start justify-between gap-3 p-3"
                  >
                    <div>
                      <p className="font-medium text-foreground">
                        {item.description}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.quantity}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums text-foreground">
                      ${item.estimatedAmountUsd.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground">
              {activeInvoice.notes}
            </p>
          </div>
        ) : (
          <div />
        )}
      </SideDrawer>
    </>
  );
}

