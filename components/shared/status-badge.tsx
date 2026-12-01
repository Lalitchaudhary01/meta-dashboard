import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_TO_VARIANT: Record<StatusTone, BadgeProps["variant"]> = {
  success: "success",
  warning: "warning",
  danger: "danger",
  info: "info",
  neutral: "default",
};

const DOT_CLASS_BY_TONE: Record<StatusTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-blue-500",
  neutral: "bg-tertiary",
};

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  withDot?: boolean;
  className?: string;
}

export function StatusBadge({
  label,
  tone = "neutral",
  withDot = true,
  className,
}: StatusBadgeProps) {
  return (
    <Badge variant={TONE_TO_VARIANT[tone]} className={cn("font-medium", className)}>
      {withDot ? (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 rounded-full", DOT_CLASS_BY_TONE[tone])}
        />
      ) : null}
      <span>{label}</span>
    </Badge>
  );
}

