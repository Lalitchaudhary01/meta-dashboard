import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { findNavItemByPath } from "@/config/navigation";

interface ComingSoonPageProps {
  path: string;
}

export function ComingSoonPage({ path }: ComingSoonPageProps) {
  const navItem = findNavItemByPath(path);
  const title = navItem?.label ?? "Module";
  const description =
    navItem?.description ??
    "This workspace module is queued for an upcoming release phase.";

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        badge={<Badge variant="outline">Phase 2+</Badge>}
      />
      <EmptyState
        icon={navItem?.icon}
        title={`${title} is coming soon`}
        description={`${description} Navigation, route structure, and layout shell are ready for implementation.`}
        badgeText="Planned Module"
        showBackToOverview
      />
    </div>
  );
}

