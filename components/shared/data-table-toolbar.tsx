import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DataTableToolbarProps {
  left?: ReactNode;
  right?: ReactNode;
  bulkBar?: ReactNode;
  className?: string;
}

export function DataTableToolbar({
  left,
  right,
  bulkBar,
  className,
}: DataTableToolbarProps) {
  return (
    <div className={cn("space-y-2.5 p-4 pb-3", className)}>
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">{left}</div>
        {right ? (
          <div className="flex flex-wrap items-center gap-2">{right}</div>
        ) : null}
      </div>
      {bulkBar}
    </div>
  );
}

