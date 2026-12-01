import type { ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  badgeText?: string;
  action?: ReactNode;
  showBackToOverview?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon = Sparkles,
  title,
  description,
  badgeText = "Planned Module",
  action,
  showBackToOverview = false,
  className,
}: EmptyStateProps) {
  return (
    <Card className={cn("border-dashed", className)}>
      <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground">
          <Icon className="h-5 w-5" />
        </div>
        <Badge variant="outline" className="mb-3">
          {badgeText}
        </Badge>
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {action}
          {showBackToOverview ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Overview
              </Link>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

