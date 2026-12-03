"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  ScheduledMessage,
  ScheduledMessageStatus,
} from "@/types/modules";

type CalendarMode = "month" | "week" | "day";

const STATUS_DOT: Record<ScheduledMessageStatus, string> = {
  Draft: "bg-slate-400",
  Upcoming: "bg-primary",
  Scheduled: "bg-primary",
  Queued: "bg-amber-500",
  Processing: "bg-blue-500",
  Sent: "bg-blue-500",
  Delivered: "bg-emerald-500",
  Read: "bg-emerald-600",
  Failed: "bg-danger",
  Cancelled: "bg-tertiary",
};

const STATUS_TONE: Record<ScheduledMessageStatus, StatusTone> = {
  Draft: "neutral",
  Upcoming: "success",
  Scheduled: "info",
  Queued: "warning",
  Processing: "info",
  Sent: "info",
  Delivered: "success",
  Read: "success",
  Failed: "danger",
  Cancelled: "neutral",
};

interface CalendarViewProps {
  messages: readonly ScheduledMessage[];
  onSelectMessage: (msg: ScheduledMessage) => void;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function CalendarView({
  messages,
  onSelectMessage,
}: CalendarViewProps) {
  const [mode, setMode] = useState<CalendarMode>("month");
  const [anchorDate, setAnchorDate] = useState(() => new Date(2026, 11, 2)); // Dec 2, 2026
  const [selectedDateIso, setSelectedDateIso] = useState("2026-12-03");

  const messagesByDate = useMemo(() => {
    const map = new Map<string, ScheduledMessage[]>();
    messages.forEach((m) => {
      const list = map.get(m.scheduledDate) ?? [];
      list.push(m);
      map.set(m.scheduledDate, list);
    });
    return map;
  }, [messages]);

  const monthDays = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 35 }).map((_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const base = new Date(anchorDate);
    const day = base.getDay();
    const start = new Date(base);
    start.setDate(base.getDate() - day);
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  function stepAnchor(dir: -1 | 1) {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (mode === "month") next.setMonth(prev.getMonth() + dir);
      else if (mode === "week") next.setDate(prev.getDate() + dir * 7);
      else next.setDate(prev.getDate() + dir);
      return next;
    });
  }

  const selectedDayMessages = messagesByDate.get(selectedDateIso) ?? [];

  return (
    <div className="space-y-4 p-4">
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => stepAnchor(-1)}
            aria-label="Previous period"
            className="h-8 w-8"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-foreground">
            {mode === "day"
              ? anchorDate.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : anchorDate.toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => stepAnchor(1)}
            aria-label="Next period"
            className="h-8 w-8"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="inline-flex rounded-md border border-border bg-background p-0.5">
          {(
            [
              ["month", "Monthly"],
              ["week", "Weekly"],
              ["day", "Daily"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium cursor-pointer",
                mode === id
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Monthly Grid */}
      {mode === "month" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-tertiary">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {monthDays.map((day) => {
              const iso = toIsoDate(day);
              const inMonth = day.getMonth() === anchorDate.getMonth();
              const isSelected = iso === selectedDateIso;
              const items = messagesByDate.get(iso) ?? [];

              return (
                <div
                  key={iso}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedDateIso(iso)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedDateIso(iso);
                    }
                  }}
                  className={cn(
                    "min-h-[86px] rounded-lg border p-2 text-left transition-colors cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary-light/30"
                      : "border-border bg-card hover:border-foreground/20",
                    !inMonth && "opacity-45"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-foreground tabular-nums">
                      {day.getDate()}
                    </span>
                    {items.length > 0 ? (
                      <span className="text-[10px] font-medium text-primary tabular-nums">
                        {items.length}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {items.slice(0, 2).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectMessage(item);
                        }}
                        className="flex w-full items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-left text-[10px] font-medium text-foreground hover:bg-accent cursor-pointer"
                      >
                        <span
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            STATUS_DOT[item.status]
                          )}
                        />
                        <span className="truncate">{item.recipientName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Weekly View */}
      {mode === "week" ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
          {weekDays.map((day) => {
            const iso = toIsoDate(day);
            const items = messagesByDate.get(iso) ?? [];
            return (
              <div
                key={iso}
                onClick={() => setSelectedDateIso(iso)}
                className={cn(
                  "min-h-[160px] rounded-lg border p-2.5 space-y-2 cursor-pointer",
                  iso === selectedDateIso
                    ? "border-primary bg-primary-light/25"
                    : "border-border bg-card"
                )}
              >
                <p className="text-xs font-semibold text-foreground">
                  {day.toLocaleDateString("en-US", {
                    weekday: "short",
                    day: "numeric",
                  })}
                </p>
                <div className="space-y-1.5">
                  {items.length === 0 ? (
                    <p className="text-[11px] text-tertiary">No deliveries</p>
                  ) : (
                    items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectMessage(item);
                        }}
                        className="w-full rounded border border-border bg-background p-2 text-left text-[11px] hover:border-primary/40 cursor-pointer"
                      >
                        <p className="font-medium text-foreground truncate">
                          {item.recipientName}
                        </p>
                        <p className="text-tertiary tabular-nums">
                          {item.scheduledTime}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Daily View */}
      {mode === "day" ? (
        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-4">
          <p className="text-xs font-semibold text-foreground">
            Schedule for {toIsoDate(anchorDate)}
          </p>
          {(messagesByDate.get(toIsoDate(anchorDate)) ?? []).length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No messages scheduled for this day.
            </p>
          ) : (
            (messagesByDate.get(toIsoDate(anchorDate)) ?? []).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectMessage(item)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 text-left text-xs hover:border-foreground/20 cursor-pointer"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    {item.recipientName} · {item.scheduledTime} ({item.timezone})
                  </p>
                  <p className="text-muted-foreground line-clamp-1">
                    {item.messagePreview}
                  </p>
                </div>
                <StatusBadge
                  label={item.status}
                  tone={STATUS_TONE[item.status]}
                />
              </button>
            ))
          )}
        </div>
      ) : null}

      {/* Selected Date Summary (in Month/Week view) */}
      {mode !== "day" ? (
        <div className="rounded-lg border border-border bg-background/60 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <Clock className="h-3.5 w-3.5 text-primary" />
              Scheduled on {selectedDateIso}
            </span>
            <span className="text-muted-foreground">
              {selectedDayMessages.length} message(s)
            </span>
          </div>

          {selectedDayMessages.length === 0 ? (
            <p className="text-xs text-tertiary">
              Click any highlighted calendar date to inspect scheduled items.
            </p>
          ) : (
            <div className="space-y-1.5">
              {selectedDayMessages.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMessage(m)}
                  className="flex w-full items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2 text-left text-xs hover:border-foreground/20 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">
                      {m.recipientName} — {m.scheduledTime} ({m.timezone})
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {m.messagePreview}
                    </p>
                  </div>
                  <StatusBadge label={m.status} tone={STATUS_TONE[m.status]} />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

