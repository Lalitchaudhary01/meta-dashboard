import type { BillingInvoiceDTO } from "../types/billing.types";

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateInvoiceTaxBreakdown(params: {
  subtotal: number;
  taxRatePercent: number;
}): {
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  totalAmount: number;
} {
  const subtotal = Math.max(0, roundCurrency(params.subtotal));
  const taxRatePercent = Math.min(50, Math.max(0, params.taxRatePercent));
  const taxAmount = roundCurrency((subtotal * taxRatePercent) / 100);
  const totalAmount = roundCurrency(subtotal + taxAmount);

  return {
    subtotal,
    taxRatePercent,
    taxAmount,
    totalAmount,
  };
}

/**
 * Generates an official printable HTML invoice document strictly for PAID verified invoices.
 */
export function buildVerifiedInvoiceHtmlDocument(
  invoice: BillingInvoiceDTO
): string {
  if (invoice.status !== "PAID" || !invoice.paidAt) {
    throw new Error(
      "Official tax invoice download is only available for verified PAID transactions."
    );
  }

  const lineItemsHtml = invoice.lineItems
    .map(
      (item) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(item.description)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(item.quantity)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(invoice.currency)} ${item.amount.toFixed(2)}</td>
      </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${escapeHtml(invoice.invoiceNumber)}</title>
</head>
<body style="font-family:Arial,sans-serif;max-width:720px;margin:32px auto;color:#0f172a;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:16px;">
    <div>
      <h1 style="margin:0;font-size:22px;">ConnectFlow Tax Invoice</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#475569;">Invoice #${escapeHtml(invoice.invoiceNumber)}</p>
    </div>
    <div style="text-align:right;font-size:13px;">
      <strong>Status: PAID</strong><br/>
      Issued: ${escapeHtml(invoice.issuedAt.slice(0, 10))}<br/>
      Paid: ${escapeHtml(invoice.paidAt.slice(0, 10))}
    </div>
  </div>
  <div style="margin:20px 0;font-size:13px;line-height:1.5;">
    <strong>Billed To:</strong> ${escapeHtml(invoice.legalNameSnapshot ?? "Workspace Customer")}<br/>
    ${invoice.gstinSnapshot ? `<strong>GSTIN:</strong> ${escapeHtml(invoice.gstinSnapshot)}<br/>` : ""}
    ${invoice.stateSnapshot || invoice.pinCodeSnapshot ? `<strong>Location:</strong> ${escapeHtml([invoice.stateSnapshot, invoice.pinCodeSnapshot].filter(Boolean).join(" - "))}<br/>` : ""}
    <strong>Billing Period:</strong> ${escapeHtml(invoice.billingPeriod)}<br/>
    ${invoice.transactionRef ? `<strong>Transaction Ref:</strong> ${escapeHtml(invoice.transactionRef)}` : ""}
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:16px;">
    <thead>
      <tr style="background:#f8fafc;">
        <th style="padding:8px;text-align:left;border-bottom:1px solid #cbd5e1;">Description</th>
        <th style="padding:8px;text-align:right;border-bottom:1px solid #cbd5e1;">Qty</th>
        <th style="padding:8px;text-align:right;border-bottom:1px solid #cbd5e1;">Amount</th>
      </tr>
    </thead>
    <tbody>${lineItemsHtml}</tbody>
  </table>
  <div style="margin-top:20px;text-align:right;font-size:14px;line-height:1.8;">
    Subtotal: ${escapeHtml(invoice.currency)} ${invoice.subtotal.toFixed(2)}<br/>
    ${escapeHtml(invoice.taxLabel)} (${invoice.taxRatePercent}%): ${escapeHtml(invoice.currency)} ${invoice.taxAmount.toFixed(2)}<br/>
    <strong>Total Paid: ${escapeHtml(invoice.currency)} ${invoice.amount.toFixed(2)}</strong>
  </div>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
