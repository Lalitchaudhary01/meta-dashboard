"use client";

import { formatNumber } from "@/lib/utils";

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  unitSuffix?: string;
}

export function ChartTooltip({
  active,
  payload,
  label,
  unitSuffix = "",
}: ChartTooltipProps) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-sm backdrop-blur-xs">
      {label ? (
        <p className="mb-1.5 text-[11px] font-medium text-tertiary">{label}</p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.name ?? "item"}-${idx}`}
            className="flex items-center justify-between gap-5"
          >
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: entry.color ?? "var(--primary)" }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-medium text-foreground tabular-nums">
              {typeof entry.value === "number"
                ? `${formatNumber(entry.value)}${unitSuffix}`
                : `${entry.value ?? ""}${unitSuffix}`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

