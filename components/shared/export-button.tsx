"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ExportButtonProps {
  label?: string;
  onExport: () => void;
  disabled?: boolean;
  className?: string;
}

export function ExportButton({
  label = "Export Report",
  onExport,
  disabled = false,
  className,
}: ExportButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={onExport}
      className={cn("h-8 gap-1.5 px-2.5 text-xs font-medium", className)}
    >
      <Download className="h-3.5 w-3.5 text-tertiary" strokeWidth={1.75} />
      <span>{label}</span>
    </Button>
  );
}

