"use client";

import { useMemo, useState } from "react";
import { Bell, CheckCheck, CheckCircle2, Trash2 } from "lucide-react";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  NotificationCategory,
  NotificationHistoryItem,
} from "@/types/settings";

interface NotificationHistoryProps {
  items: readonly NotificationHistoryItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
}

const CATEGORIES: readonly NotificationCategory[] = [
  "Campaigns",
  "Inbox",
  "Contacts",
  "Templates",
  "Team",
  "Security",
  "System",
];

export function NotificationHistory({
  items,
  onMarkRead,
  onMarkAllRead,
  onDelete,
}: NotificationHistoryProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const unreadCount = useMemo(
    () => items.filter((n) => !n.read).length,
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (statusFilter === "unread" && item.read) return false;
      if (statusFilter === "read" && !item.read) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, statusFilter]);

  return (
    <SettingsSectionCard
      title="Notification History"
      description="Recent alerts generated in your workspace demo timeline."
      headerRight={
        <div className="flex items-center gap-2">
          <Badge variant={unreadCount > 0 ? "info" : "default"}>
            {unreadCount} unread
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unreadCount === 0}
            onClick={onMarkAllRead}
          >
            <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
            Mark All as Read
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search notifications..."
            ariaLabel="Search notification history"
            className="w-full sm:w-64"
          />
          <FilterDropdown
            label="Category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { label: "All categories", value: "all" },
              ...CATEGORIES.map((c) => ({ label: c, value: c })),
            ]}
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: "All", value: "all" },
              { label: "Unread", value: "unread" },
              { label: "Read", value: "read" },
            ]}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications to display"
            description="Adjust your filters or check back when new workspace alerts arrive."
          />
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {filtered.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col gap-3 p-3.5 sm:flex-row sm:items-start sm:justify-between",
                  !item.read && "bg-primary/[0.03]"
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      item.read ? "bg-border" : "bg-primary"
                    )}
                    aria-label={item.read ? "Read" : "Unread"}
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        {item.title}
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {item.category}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.description}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.timestamp}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {!item.read ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => onMarkRead(item.id)}
                    >
                      <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-primary" />
                      Mark Read
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-danger"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => onDelete(item.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </SettingsSectionCard>
  );
}

