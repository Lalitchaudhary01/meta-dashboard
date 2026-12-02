"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormModal } from "@/components/shared/form-modal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/types/api";
import { contactFormSchema, type ContactFormValues } from "../schemas/contact.schema";
import { normalizeDigits } from "../services/contact.client.service";
import type { Contact, ContactGroup } from "@/types/crm";

interface ContactFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingContact?: Contact | null;
  existingContacts: readonly Contact[];
  groups: readonly ContactGroup[];
  onSubmitContact: (
    values: ContactFormValues
  ) => Promise<ActionResult<{ id: string }>>;
}

export function ContactFormModal({
  open,
  onOpenChange,
  editingContact,
  existingContacts,
  groups,
  onSubmitContact,
}: ContactFormModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      name: "",
      countryCode: "+91",
      phone: "",
      email: "",
      company: "",
      city: "",
      country: "",
      tagsText: "",
      groupIds: [],
      optInStatus: "pending",
      optInSource: "Manual Entry",
      notes: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingContact) {
      reset({
        name: editingContact.name,
        countryCode: editingContact.countryCode,
        phone: editingContact.phone,
        email: editingContact.email,
        company: editingContact.company,
        city: editingContact.city,
        country: editingContact.country,
        tagsText: editingContact.tags.join(", "),
        groupIds: editingContact.groupIds,
        optInStatus: editingContact.optInStatus,
        optInSource: editingContact.optInSource,
        notes: "",
      });
    } else {
      reset({
        name: "",
        countryCode: "+91",
        phone: "",
        email: "",
        company: "",
        city: "",
        country: "",
        tagsText: "",
        groupIds: [],
        optInStatus: "pending",
        optInSource: "Manual Entry",
        notes: "",
      });
    }
  }, [open, editingContact, reset]);

  const selectedGroupIds = useWatch({ control, name: "groupIds" });
  const staticGroups = groups.filter((g) => g.type === "static");

  function toggleGroup(groupId: string) {
    const next = selectedGroupIds.includes(groupId)
      ? selectedGroupIds.filter((id) => id !== groupId)
      : [...selectedGroupIds, groupId];
    setValue("groupIds", next);
  }

  async function onValidSubmit(values: ContactFormValues) {
    setServerError(null);
    const normalized = normalizeDigits(`${values.countryCode}${values.phone}`);
    const duplicate = existingContacts.find(
      (c) =>
        c.id !== editingContact?.id &&
        normalizeDigits(`${c.countryCode}${c.phone}`) === normalized
    );
    if (duplicate) {
      setError("phone", {
        type: "manual",
        message: `Phone number already assigned to ${duplicate.name}`,
      });
      return;
    }

    const res = await onSubmitContact(values);
    if (!res.success) {
      setServerError(res.error ?? "Could not save contact.");
      return;
    }
    onOpenChange(false);
  }

  return (
    <FormModal
      open={open}
      onOpenChange={(next) => {
        if (next) setServerError(null);
        onOpenChange(next);
      }}
      title={editingContact ? "Edit Contact" : "Add Contact"}
      description={
        editingContact
          ? "Update customer profile, group membership, and WhatsApp consent status."
          : "Add a customer to your ConnectFlow directory. Opt-in consent is tracked separately from contact creation."
      }
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onValidSubmit)} className="space-y-4">
        {serverError ? (
          <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {serverError}
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="contact-name" className="text-xs font-medium text-foreground">
              Full Name <span className="text-danger">*</span>
            </label>
            <Input
              id="contact-name"
              placeholder="e.g. Ananya Kapoor"
              {...register("name")}
            />
            {errors.name ? (
              <p className="text-[11px] text-danger">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-cc" className="text-xs font-medium text-foreground">
              Country Code <span className="text-danger">*</span>
            </label>
            <Input
              id="contact-cc"
              placeholder="+91"
              {...register("countryCode")}
            />
            {errors.countryCode ? (
              <p className="text-[11px] text-danger">
                {errors.countryCode.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-phone" className="text-xs font-medium text-foreground">
              Phone Number <span className="text-danger">*</span>
            </label>
            <Input
              id="contact-phone"
              placeholder="9820411290"
              {...register("phone")}
            />
            {errors.phone ? (
              <p className="text-[11px] text-danger">{errors.phone.message}</p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-email" className="text-xs font-medium text-foreground">
              Email
            </label>
            <Input
              id="contact-email"
              type="email"
              placeholder="name@company.com"
              {...register("email")}
            />
            {errors.email ? (
              <p className="text-[11px] text-danger">{errors.email.message}</p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-company" className="text-xs font-medium text-foreground">
              Company
            </label>
            <Input
              id="contact-company"
              placeholder="Acme Corp"
              {...register("company")}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-city" className="text-xs font-medium text-foreground">
              City
            </label>
            <Input id="contact-city" placeholder="Mumbai" {...register("city")} />
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-country" className="text-xs font-medium text-foreground">
              Country
            </label>
            <Input
              id="contact-country"
              placeholder="India"
              {...register("country")}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-optin" className="text-xs font-medium text-foreground">
              WhatsApp Opt-in Status <span className="text-danger">*</span>
            </label>
            <Select id="contact-optin" {...register("optInStatus")}>
              <option value="opted_in">Opted In (Verified Consent)</option>
              <option value="pending">Pending Consent</option>
              <option value="opted_out">Opted Out (Suppressed)</option>
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="contact-source" className="text-xs font-medium text-foreground">
              Opt-in Source <span className="text-danger">*</span>
            </label>
            <Input
              id="contact-source"
              placeholder="Checkout Opt-in Checkbox"
              {...register("optInSource")}
            />
            {errors.optInSource ? (
              <p className="text-[11px] text-danger">
                {errors.optInSource.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="contact-tags" className="text-xs font-medium text-foreground">
              Tags (comma separated)
            </label>
            <Input
              id="contact-tags"
              placeholder="VIP, Enterprise, Shopify"
              {...register("tagsText")}
            />
          </div>
        </div>

        {staticGroups.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">
              Contact Groups
            </p>
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-background/50 p-3 sm:grid-cols-2">
              {staticGroups.map((group) => {
                const checked = selectedGroupIds.includes(group.id);
                return (
                  <label
                    key={group.id}
                    className="flex items-center gap-2 text-xs text-foreground cursor-pointer"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleGroup(group.id)}
                      ariaLabel={`Include in ${group.name}`}
                    />
                    <span className="truncate">{group.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

        {!editingContact ? (
          <div className="space-y-1">
            <label htmlFor="contact-notes" className="text-xs font-medium text-foreground">
              Initial Notes
            </label>
            <Textarea
              id="contact-notes"
              rows={2}
              placeholder="Add any context or customer preferences..."
              {...register("notes")}
            />
          </div>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving..."
              : editingContact
                ? "Save Changes"
                : "Add Contact"}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}
