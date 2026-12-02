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
import { formatNumber } from "@/lib/utils";
import type { CampaignStatus, RecentCampaignRow } from "@/types/dashboard";

const STATUS_TONE_MAP: Record<CampaignStatus, StatusTone> = {
  Completed: "success",
  Running: "info",
  Scheduled: "warning",
  Failed: "danger",
};

interface RecentCampaignsProps {
  campaigns: readonly RecentCampaignRow[];
}

export function RecentCampaigns({ campaigns }: RecentCampaignsProps) {
  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="space-y-0.5">
          <CardTitle id="recent-campaigns-title">Recent Campaigns</CardTitle>
          <CardDescription>
            Latest broadcast dispatches and delivery funnel figures.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="px-0 pb-2">
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="recent-campaigns-title"
          className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-y border-border bg-background/50 text-[11px] font-medium text-tertiary">
                <th scope="col" className="py-2 pl-5 pr-3 font-medium">
                  Campaign Name
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Audience
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Sent
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Delivered
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Read
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Status
                </th>
                <th
                  scope="col"
                  className="py-2 pl-3 pr-5 text-right font-medium"
                >
                  Created Date
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {campaigns.map((campaign) => (
                <tr
                  key={campaign.id}
                  className="transition-colors duration-150 hover:bg-accent/50"
                >
                  <th
                    scope="row"
                    className="py-3 pl-5 pr-3 font-medium text-foreground whitespace-nowrap"
                  >
                    {campaign.name}
                  </th>
                  <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">
                    {campaign.audience}
                  </td>
                  <td className="px-3 py-3 text-right text-foreground tabular-nums whitespace-nowrap">
                    {formatNumber(campaign.sent)}
                  </td>
                  <td className="px-3 py-3 text-right text-foreground tabular-nums whitespace-nowrap">
                    {formatNumber(campaign.delivered)}
                  </td>
                  <td className="px-3 py-3 text-right text-foreground tabular-nums whitespace-nowrap">
                    {formatNumber(campaign.read)}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <StatusBadge
                      label={campaign.status}
                      tone={STATUS_TONE_MAP[campaign.status]}
                    />
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right text-tertiary whitespace-nowrap">
                    {campaign.createdDate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
