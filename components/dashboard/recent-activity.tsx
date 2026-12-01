import {
  FileCheck2,
  Megaphone,
  Smartphone,
  Upload,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import {
  StatusBadge,
  type StatusTone,
} from "@/components/shared/status-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  ActivityStatus,
  ActivityTimelineItem,
  ActivityType,
} from "@/types/dashboard";

const ACTIVITY_ICON_MAP: Record<ActivityType, LucideIcon> = {
  whatsapp: Smartphone,
  campaign: Megaphone,
  contacts: Upload,
  template: FileCheck2,
  team: UserPlus,
};

const ACTIVITY_STATUS_TONE: Record<ActivityStatus, StatusTone> = {
  Pending: "warning",
  Active: "info",
  Completed: "success",
  Approved: "success",
  Sent: "neutral",
};

interface RecentActivityProps {
  items: readonly ActivityTimelineItem[];
}

export function RecentActivity({ items }: RecentActivityProps) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-3">
        <CardTitle>Recent Activity</CardTitle>
        <CardDescription>
          Latest workspace events and onboarding updates.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1">
        <ol className="relative space-y-4 before:absolute before:left-[13px] before:top-2 before:bottom-2 before:w-px before:bg-border">
          {items.map((item) => {
            const Icon = ACTIVITY_ICON_MAP[item.type];
            return (
              <li key={item.id} className="relative flex gap-3">
                <div className="relative z-10 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-border bg-card text-tertiary">
                  <Icon
                    className="h-3 w-3"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-foreground">
                      {item.title}
                    </p>
                    {item.status ? (
                      <StatusBadge
                        label={item.status}
                        tone={ACTIVITY_STATUS_TONE[item.status]}
                        withDot={false}
                      />
                    ) : null}
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                  <p className="text-[11px] text-tertiary">{item.timestamp}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
