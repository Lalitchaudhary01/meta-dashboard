import { StatCard } from "@/components/dashboard/stat-card";
import type { KpiMetric } from "@/types/dashboard";

interface StatsGridProps {
  metrics: readonly KpiMetric[];
}

export function StatsGrid({ metrics }: StatsGridProps) {
  return (
    <section aria-label="Key messaging metrics">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {metrics.map((metric) => (
          <StatCard key={metric.id} metric={metric} />
        ))}
      </div>
    </section>
  );
}
