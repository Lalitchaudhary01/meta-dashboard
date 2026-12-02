import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatNumber } from "@/lib/utils";

interface StatsCardProps {
  label: string;
  value: number | string;
  helperText?: string;
  icon?: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger";
  className?: string;
}

export function StatsCard({
  label,
  value,
  helperText,
  icon: Icon,
  tone = "default",
  className,
}: StatsCardProps) {
  const formatted = typeof value === "number" ? formatNumber(value) : value;

  return (
    <Card className={cn("h-full hover:border-foreground/15", className)}>
      <CardContent className="flex h-full flex-col justify-between p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[12px] font-medium text-muted-foreground">
            {label}
          </span>
          {Icon ? (
            <Icon
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                tone === "success"
                  ? "text-primary"
                  : tone === "warning"
                    ? "text-warning"
                    : tone === "danger"
                      ? "text-danger"
                      : "text-tertiary"
              )}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          ) : null}
        </div>

        <div className="mt-2.5">
          <span className="text-[22px] font-semibold leading-none tracking-[-0.025em] text-foreground tabular-nums">
            {formatted}
          </span>
        </div>

        {helperText ? (
          <p className="mt-2 truncate text-[11.5px] text-tertiary">
            {helperText}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

