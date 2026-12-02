"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SegmentBuilder } from "./segment-builder";
import { FormModal } from "@/components/shared/form-modal";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/types/api";
import { groupFormSchema, type GroupFormValues } from "../schemas/group.schema";
import { formatFullPhone } from "@/features/contacts";
import { cn } from "@/lib/utils";
import type { Contact, ContactGroup, SegmentDefinition } from "@/types/crm";

const GROUP_COLOR_OPTIONS = [
  { label: "Emerald", value: "#16A36A" },
  { label: "Blue", value: "#2563EB" },
  { label: "Amber", value: "#D97706" },
  { label: "Violet", value: "#7C3AED" },
  { label: "Rose", value: "#E11D48" },
] as const;

interface GroupFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingGroup?: ContactGroup | null;
  contacts: readonly Contact[];
  onSaveGroup: (payload: {
    name: string;
    description: string;
    color: string;
    type: "static" | "dynamic";
    memberIds: string[];
    segment?: SegmentDefinition;
    tags: string[];
  }) => Promise<ActionResult<{ id: string }>>;
}

const DEFAULT_SEGMENT: SegmentDefinition = {
  combinator: "AND",
  conditions: [
    {
      id: "cond-init-1",
      field: "optInStatus",
      operator: "equals",
      value: "opted_in",
    },
  ],
};

export function GroupFormModal({
  open,
  onOpenChange,
  editingGroup,
  contacts,
  onSaveGroup,
}: GroupFormModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={editingGroup ? "Edit Contact Group" : "Create Contact Group"}
      description="Create a static contact list or a rule-based dynamic segment."
      maxWidthClass="max-w-2xl"
    >
      {open ? (
        <GroupFormContent
          key={editingGroup?.id ?? "new"}
          editingGroup={editingGroup}
          contacts={contacts}
          onClose={() => onOpenChange(false)}
          onSaveGroup={onSaveGroup}
        />
      ) : null}
    </FormModal>
  );
}

function GroupFormContent({
  editingGroup,
  contacts,
  onClose,
  onSaveGroup,
}: {
  editingGroup?: ContactGroup | null;
  contacts: readonly Contact[];
  onClose: () => void;
  onSaveGroup: GroupFormModalProps["onSaveGroup"];
}) {
  const [contactSearch, setContactSearch] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [segment, setSegment] = useState<SegmentDefinition>(
    editingGroup?.segment ?? DEFAULT_SEGMENT
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: editingGroup
      ? {
          name: editingGroup.name,
          description: editingGroup.description,
          color: editingGroup.color,
          type: editingGroup.type,
          memberIds: editingGroup.memberIds,
          tagsText: editingGroup.tags.join(", "),
        }
      : {
          name: "",
          description: "",
          color: "#16A36A",
          type: "static",
          memberIds: [],
          tagsText: "",
        },
  });

  const groupType = useWatch({ control, name: "type" });
  const selectedColor = useWatch({ control, name: "color" });
  const memberIds = useWatch({ control, name: "memberIds" });

  const filteredContacts = contacts.filter((c) => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q) ||
      c.phone.includes(q)
    );
  });

  function toggleMember(id: string) {
    const next = memberIds.includes(id)
      ? memberIds.filter((m) => m !== id)
      : [...memberIds, id];
    setValue("memberIds", next);
  }

  async function onValidSubmit(values: GroupFormValues) {
    setServerError(null);
    const tags = values.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const res = await onSaveGroup({
      name: values.name,
      description: values.description,
      color: values.color,
      type: values.type,
      memberIds: values.type === "static" ? values.memberIds : [],
      segment: values.type === "dynamic" ? segment : undefined,
      tags,
    });
    if (!res.success) {
      setServerError(res.error ?? "Failed to save contact group.");
      return;
    }
    onClose();
  }

  return (
    <form onSubmit={handleSubmit(onValidSubmit)} className="space-y-4">
      {serverError ? (
        <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {serverError}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="group-name" className="text-xs font-medium text-foreground">
            Group Name <span className="text-danger">*</span>
          </label>
          <Input
            id="group-name"
            placeholder="e.g. Q4 Enterprise VIPs"
            {...register("name")}
          />
          {errors.name ? (
            <p className="text-[11px] text-danger">{errors.name.message}</p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label htmlFor="group-type" className="text-xs font-medium text-foreground">
            Group Type
          </label>
          <Select id="group-type" {...register("type")}>
            <option value="static">Static Group (Manual selection)</option>
            <option value="dynamic">Dynamic Segment (Rule-based)</option>
          </Select>
        </div>

        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="group-desc" className="text-xs font-medium text-foreground">
            Description <span className="text-danger">*</span>
          </label>
          <Textarea
            id="group-desc"
            rows={2}
            placeholder="Describe the purpose of this audience group..."
            {...register("description")}
          />
          {errors.description ? (
            <p className="text-[11px] text-danger">
              {errors.description.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-foreground">Group Color</span>
          <div className="flex items-center gap-2 pt-1">
            {GROUP_COLOR_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-label={opt.label}
                onClick={() => setValue("color", opt.value)}
                className={cn(
                  "h-6 w-6 rounded-full border-2 transition-transform cursor-pointer",
                  selectedColor === opt.value
                    ? "scale-110 border-foreground"
                    : "border-transparent"
                )}
                style={{ backgroundColor: opt.value }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="group-tags" className="text-xs font-medium text-foreground">
            Group Tags
          </label>
          <Input
            id="group-tags"
            placeholder="VIP, Marketing"
            {...register("tagsText")}
          />
        </div>
      </div>

      {groupType === "static" ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">
              Initial Contacts ({memberIds.length} selected)
            </span>
            <SearchInput
              value={contactSearch}
              onChange={setContactSearch}
              placeholder="Filter contacts..."
              className="w-52"
            />
          </div>

          <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {filteredContacts.map((c) => {
              const checked = memberIds.includes(c.id);
              return (
                <label
                  key={c.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-accent/50 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleMember(c.id)}
                      ariaLabel={`Select ${c.name}`}
                    />
                    <span className="truncate font-medium text-foreground">
                      {c.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-tertiary tabular-nums">
                    {formatFullPhone(c.countryCode, c.phone)}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ) : (
        <SegmentBuilder
          value={segment}
          onChange={setSegment}
          contacts={contacts}
        />
      )}

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isSubmitting}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {isSubmitting
            ? "Saving..."
            : editingGroup
              ? "Save Group"
              : groupType === "dynamic"
                ? "Save Segment"
                : "Create Group"}
        </Button>
      </div>
    </form>
  );
}
