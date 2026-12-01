import {
  AlertCircle,
  CheckCheck,
  Eye,
  MessageCircle,
  Send,
  TrendingDown,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn, formatNumber, formatSignedPercent } from "@/lib/utils";
import type { KpiIconName, KpiMetric } from "@/types/dashboard";

const ICON_MAP: Record<KpiIconName, LucideIcon> = {
  users: Users,
  send: Send,
  "check-check": CheckCheck,
  eye: Eye,
  "message-circle": MessageCircle,
  "alert-circle": AlertCircle,
};

interface StatCardProps {
  metric: KpiMetric;
}

export function StatCard({ metric }: StatCardProps) {
  const Icon = ICON_MAP[metric.icon];
  const isPositive = metric.growth >= 0;
  const isFailedMetric = metric.id === "failed-messages";

  // For failed messages, a negative delta reflects fewer failures.
  const isFavorable = isFailedMetric ? metric.growth <= 0 : isPositive;

  return (
    <Card className="h-full hover:border-foreground/15">
      <CardContent className="flex h-full flex-col justify-between p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[12px] font-medium text-muted-foreground">
            {metric.label}
          </span>
          <Icon
            className="h-3.5 w-3.5 shrink-0 text-tertiary"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <span className="text-[22px] font-semibold leading-none tracking-[-0.025em] text-foreground tabular-nums">
            {formatNumber(metric.value)}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none tabular-nums",
              isFavorable
                ? "bg-success-soft text-primary-light-foreground"
                : "bg-danger-soft text-danger"
            )}
          >
            {isPositive ? (
              <TrendingUp className="h-2.5 w-2.5" aria-hidden="true" />
            ) : (
              <TrendingDown className="h-2.5 w-2.5" aria-hidden="true" />
            )}
            <span>{formatSignedPercent(metric.growth)}</span>
          </span>
        </div>

        <p className="mt-2 truncate text-[11.5px] text-tertiary">
          {metric.helperText}
        </p>
      </CardContent>
    </Card>
  );
}
