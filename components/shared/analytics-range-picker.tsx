"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Calendar, Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn, getAnalyticsRangeLabel } from "@/lib/utils";
import type {
  AnalyticsRangePreset,
  AnalyticsRangeSelection,
} from "@/types/modules";

const OPTIONS: ReadonlyArray<{ value: AnalyticsRangePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last_7_days", label: "Last 7 Days" },
  { value: "last_30_days", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "custom", label: "Custom Date Range" },
];

const customSchema = z
  .object({
    from: z.string().min(1, "Start date required"),
    to: z.string().min(1, "End date required"),
  })
  .refine((d) => d.from <= d.to, {
    message: "End date must be on or after start date",
    path: ["to"],
  });

type CustomValues = z.infer<typeof customSchema>;

interface AnalyticsRangePickerProps {
  value: AnalyticsRangeSelection;
  onChange: (next: AnalyticsRangeSelection) => void;
}

export function AnalyticsRangePicker({
  value,
  onChange,
}: AnalyticsRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [showCustom, setShowCustom] = useState(value.preset === "custom");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomValues>({
    resolver: zodResolver(customSchema),
    defaultValues: {
      from: value.custom?.from ?? "2026-11-01",
      to: value.custom?.to ?? "2026-12-02",
    },
  });

  function selectPreset(preset: AnalyticsRangePreset) {
    if (preset === "custom") {
      setShowCustom(true);
      return;
    }
    setShowCustom(false);
    onChange({ preset });
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-2 px-2.5 text-xs font-medium"
          aria-label="Select analytics date range"
        >
          <Calendar className="h-3.5 w-3.5 text-tertiary" strokeWidth={1.75} />
          <span>{getAnalyticsRangeLabel(value)}</span>
          <ChevronDown className="h-3.5 w-3.5 text-tertiary" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2">
        <div className="space-y-1">
          {OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => selectPreset(opt.value)}
              className={cn(
                "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent cursor-pointer",
                value.preset === opt.value
                  ? "bg-accent font-medium text-foreground"
                  : "text-muted-foreground"
              )}
            >
              <span>{opt.label}</span>
              {value.preset === opt.value ? (
                <Check className="h-3.5 w-3.5 text-primary" />
              ) : null}
            </button>
          ))}
        </div>

        {showCustom ? (
          <form
            onSubmit={handleSubmit((vals) => {
              onChange({ preset: "custom", custom: vals });
              setOpen(false);
            })}
            className="mt-2 space-y-2 border-t border-border pt-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">From</label>
                <Input type="date" className="h-8 px-2 text-xs" {...register("from")} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">To</label>
                <Input type="date" className="h-8 px-2 text-xs" {...register("to")} />
              </div>
            </div>
            {errors.from || errors.to ? (
              <p className="text-[11px] text-danger">
                {errors.to?.message ?? errors.from?.message}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowCustom(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Apply
              </Button>
            </div>
          </form>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

