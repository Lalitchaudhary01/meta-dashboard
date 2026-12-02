import type { LucideIcon } from "lucide-react";
import { Clock } from "lucide-react";

export interface ActivityEvent {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  icon?: LucideIcon;
}

interface ActivityTimelineProps {
  items: readonly ActivityEvent[];
  emptyMessage?: string;
}

export function ActivityTimeline({
  items,
  emptyMessage = "No activity recorded yet.",
}: ActivityTimelineProps) {
  if (items.length === 0) {
    return (
      <p className="py-4 text-xs text-muted-foreground">{emptyMessage}</p>
    );
  }

  return (
    <ol className="relative space-y-4 before:absolute before:left-[13px] before:top-2 before:bottom-2 before:w-px before:bg-border">
      {items.map((item) => {
        const Icon = item.icon ?? Clock;
        return (
          <li key={item.id} className="relative flex gap-3">
            <div className="relative z-10 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-border bg-card text-tertiary">
              <Icon className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
              <p className="text-xs font-medium text-foreground">{item.title}</p>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                {item.description}
              </p>
              <p className="text-[11px] text-tertiary">{item.timestamp}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

