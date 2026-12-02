"use client";

import type { ReactNode } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { SettingsNavigation } from "@/components/settings/settings-navigation";
import { Card } from "@/components/ui/card";

interface SettingsLayoutProps {
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
  maxWidthClass?: string;
}

export function SettingsLayout({
  title,
  description,
  actions,
  children,
  maxWidthClass = "max-w-4xl",
}: SettingsLayoutProps) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} actions={actions} />

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside className="lg:sticky lg:top-20 lg:w-60 lg:shrink-0">
          <SettingsNavigation />
        </aside>

        <div className={`min-w-0 flex-1 space-y-6 ${maxWidthClass}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

interface SettingsSectionCardProps {
  title: string;
  description?: string;
  headerRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function SettingsSectionCard({
  title,
  description,
  headerRight,
  footer,
  children,
}: SettingsSectionCardProps) {
  return (
    <Card className="overflow-hidden border border-border bg-card">
      <div className="flex flex-col gap-2 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {headerRight ? <div className="shrink-0">{headerRight}</div> : null}
      </div>

      <div className="p-5">{children}</div>

      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-5 py-3">
          {footer}
        </div>
      ) : null}
    </Card>
  );
}

