import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface TagBadgeProps {
  label: string;
  onRemove?: () => void;
  className?: string;
}

export function TagBadge({ label, onRemove, className }: TagBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-border bg-secondary/70 px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground",
        className
      )}
    >
      <span>{label}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove tag ${label}`}
          className="rounded-xs p-0.5 text-tertiary transition-colors hover:bg-accent hover:text-foreground cursor-pointer"
        >
          <X className="h-2.5 w-2.5" />
        </button>
      ) : null}
    </span>
  );
}

