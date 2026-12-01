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
import { DATE_RANGE_OPTIONS, getRangeLabel } from "@/config/dashboard";
import { cn } from "@/lib/utils";
import type { DateRangePreset, DateRangeSelection } from "@/types/dashboard";

const customRangeSchema = z
  .object({
    from: z.string().min(1, "Start date is required"),
    to: z.string().min(1, "End date is required"),
  })
  .refine((data) => data.from <= data.to, {
    message: "End date must be on or after start date",
    path: ["to"],
  });

type CustomRangeValues = z.infer<typeof customRangeSchema>;

interface DateRangePickerProps {
  value: DateRangeSelection;
  onChange: (next: DateRangeSelection) => void;
}

export function DateRangePicker({ value, onChange }: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(
    value.preset === "custom"
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomRangeValues>({
    resolver: zodResolver(customRangeSchema),
    defaultValues: {
      from: value.custom?.from ?? "2026-11-01",
      to: value.custom?.to ?? "2026-12-01",
    },
  });

  function handlePresetSelect(preset: DateRangePreset) {
    if (preset === "custom") {
      setShowCustomForm(true);
      return;
    }
    setShowCustomForm(false);
    onChange({ preset });
    setOpen(false);
  }

  function onSubmitCustom(values: CustomRangeValues) {
    onChange({
      preset: "custom",
      custom: { from: values.from, to: values.to },
    });
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-2 px-2.5 text-xs font-medium"
          aria-label="Select date range"
        >
          <Calendar
            className="h-3.5 w-3.5 text-tertiary"
            strokeWidth={1.75}
          />
          <span>{getRangeLabel(value)}</span>
          <ChevronDown
            className="h-3.5 w-3.5 text-tertiary"
            strokeWidth={1.75}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2">
        <div className="space-y-1">
          {DATE_RANGE_OPTIONS.map((option) => {
            const isSelected =
              option.value === value.preset ||
              (option.value === "custom" && showCustomForm);
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handlePresetSelect(option.value)}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent cursor-pointer",
                  isSelected
                    ? "bg-accent font-medium text-foreground"
                    : "text-muted-foreground"
                )}
              >
                <span>{option.label}</span>
                {value.preset === option.value ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : null}
              </button>
            );
          })}
        </div>

        {showCustomForm ? (
          <form
            onSubmit={handleSubmit(onSubmitCustom)}
            className="mt-2 space-y-2.5 border-t border-border pt-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label
                  htmlFor="range-from"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  From
                </label>
                <Input
                  id="range-from"
                  type="date"
                  className="h-8 px-2 text-xs"
                  {...register("from")}
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="range-to"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  To
                </label>
                <Input
                  id="range-to"
                  type="date"
                  className="h-8 px-2 text-xs"
                  {...register("to")}
                />
              </div>
            </div>
            {errors.from || errors.to ? (
              <p className="text-xs text-danger">
                {errors.to?.message ?? errors.from?.message}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowCustomForm(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Apply range
              </Button>
            </div>
          </form>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

