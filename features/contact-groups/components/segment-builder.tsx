"use client";

import { Plus, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { evaluateSegmentContacts } from "../services/group.client.service";
import { cn } from "@/lib/utils";
import type {
  Contact,
  SegmentCombinator,
  SegmentCondition,
  SegmentDefinition,
  SegmentField,
  SegmentOperator,
} from "@/types/crm";

const FIELD_OPTIONS: ReadonlyArray<{ value: SegmentField; label: string }> = [
  { value: "name", label: "Contact Name" },
  { value: "city", label: "City" },
  { value: "country", label: "Country" },
  { value: "company", label: "Company" },
  { value: "tags", label: "Tags" },
  { value: "createdAt", label: "Created Date (YYYY-MM-DD)" },
  { value: "lastInteractionAt", label: "Last Interaction (YYYY-MM-DD)" },
  { value: "optInStatus", label: "WhatsApp Opt-in Status" },
];

const OPERATOR_OPTIONS: ReadonlyArray<{
  value: SegmentOperator;
  label: string;
}> = [
  { value: "contains", label: "contains" },
  { value: "equals", label: "equals" },
  { value: "not_equals", label: "does not equal" },
  { value: "before", label: "before" },
  { value: "after", label: "after" },
];

interface SegmentBuilderProps {
  value: SegmentDefinition;
  onChange: (next: SegmentDefinition) => void;
  contacts: readonly Contact[];
}

export function SegmentBuilder({
  value,
  onChange,
  contacts,
}: SegmentBuilderProps) {
  const matchedContacts = evaluateSegmentContacts(contacts, value);

  function setCombinator(combinator: SegmentCombinator) {
    onChange({ ...value, combinator });
  }

  function addCondition() {
    const newCondition: SegmentCondition = {
      id: `cond-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      field: "country",
      operator: "equals",
      value: "",
    };
    onChange({
      ...value,
      conditions: [...value.conditions, newCondition],
    });
  }

  function updateCondition(id: string, patch: Partial<SegmentCondition>) {
    onChange({
      ...value,
      conditions: value.conditions.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    });
  }

  function removeCondition(id: string) {
    onChange({
      ...value,
      conditions: value.conditions.filter((c) => c.id !== id),
    });
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-background/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-foreground">Match</span>
          <div className="inline-flex rounded-md border border-border bg-card p-0.5">
            {(["AND", "OR"] as const).map((comb) => (
              <button
                key={comb}
                type="button"
                onClick={() => setCombinator(comb)}
                className={cn(
                  "rounded px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
                  value.combinator === comb
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {comb}
              </button>
            ))}
          </div>
          <span className="text-muted-foreground">of the following rules:</span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-md bg-primary-light px-2.5 py-1 text-[11px] font-medium text-primary-light-foreground tabular-nums">
          <Users className="h-3 w-3" />
          <span>{matchedContacts.length} matching contact(s)</span>
        </span>
      </div>

      <div className="space-y-2">
        {value.conditions.map((cond) => (
          <div
            key={cond.id}
            className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_140px_1fr_auto]"
          >
            <Select
              value={cond.field}
              onChange={(e) =>
                updateCondition(cond.id, {
                  field: e.target.value as SegmentField,
                  value:
                    e.target.value === "optInStatus" ? "opted_in" : cond.value,
                })
              }
              className="h-8 text-xs"
            >
              {FIELD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Select
              value={cond.operator}
              onChange={(e) =>
                updateCondition(cond.id, {
                  operator: e.target.value as SegmentOperator,
                })
              }
              className="h-8 text-xs"
            >
              {OPERATOR_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            {cond.field === "optInStatus" ? (
              <Select
                value={cond.value}
                onChange={(e) =>
                  updateCondition(cond.id, { value: e.target.value })
                }
                className="h-8 text-xs"
              >
                <option value="opted_in">Opted In</option>
                <option value="pending">Pending</option>
                <option value="opted_out">Opted Out</option>
              </Select>
            ) : (
              <Input
                value={cond.value}
                onChange={(e) =>
                  updateCondition(cond.id, { value: e.target.value })
                }
                placeholder="Value..."
                className="h-8 text-xs"
              />
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={value.conditions.length <= 1}
              onClick={() => removeCondition(cond.id)}
              aria-label="Remove condition"
              className="h-8 w-8 text-tertiary hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addCondition}
          className="h-7 gap-1 text-xs"
        >
          <Plus className="h-3 w-3" />
          Add Condition
        </Button>

        {matchedContacts.length > 0 ? (
          <p className="truncate text-[11px] text-muted-foreground">
            Sample:{" "}
            {matchedContacts
              .slice(0, 3)
              .map((c) => c.name)
              .join(", ")}
            {matchedContacts.length > 3
              ? ` +${matchedContacts.length - 3} more`
              : ""}
          </p>
        ) : null}
      </div>
    </div>
  );
}

