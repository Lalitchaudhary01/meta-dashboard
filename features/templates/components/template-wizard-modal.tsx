"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { FormModal } from "@/components/shared/form-modal";
import { TemplatePreview } from "@/components/shared/template-preview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  templateWizardSchema,
  type TemplateWizardValues,
} from "../schemas/template.schema";
import {
  extractTemplateVariables,
  getTemplateEstimatedCost,
  validateTemplateButtons,
} from "../services/template.client.service";
import { cn } from "@/lib/utils";
import type {
  ManagedTemplate,
  TemplateButton,
  TemplateButtonType,
  TemplateHeaderType,
  TemplateStatus,
} from "@/types/modules";

const STEPS = [
  "1. Basic Details",
  "2. Header",
  "3. Message Body",
  "4. Footer & Buttons",
  "5. Review",
] as const;

interface TemplateWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTemplate?: ManagedTemplate | null;
  onSaveTemplate: (
    payload: Omit<
      ManagedTemplate,
      "id" | "createdAt" | "updatedAt" | "sentCount" | "deliveredCount" | "readCount"
    >
  ) => void;
}

export function TemplateWizardModal({
  open,
  onOpenChange,
  editingTemplate,
  onSaveTemplate,
}: TemplateWizardModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={editingTemplate ? "Edit Message Template" : "Create Message Template"}
      description="Build a WhatsApp Business template. Live submission and approval require Meta Cloud API integration."
      maxWidthClass="max-w-3xl"
    >
      {open ? (
        <TemplateWizardContent
          key={editingTemplate?.id ?? "new"}
          editingTemplate={editingTemplate}
          onClose={() => onOpenChange(false)}
          onSaveTemplate={onSaveTemplate}
        />
      ) : null}
    </FormModal>
  );
}

function TemplateWizardContent({
  editingTemplate,
  onClose,
  onSaveTemplate,
}: {
  editingTemplate?: ManagedTemplate | null;
  onClose: () => void;
  onSaveTemplate: TemplateWizardModalProps["onSaveTemplate"];
}) {
  const [step, setStep] = useState(1);
  const [sampleValues, setSampleValues] = useState<Record<string, string>>(
    editingTemplate?.sampleValues ?? { "1": "Ananya", "2": "#VR-884" }
  );
  const [buttons, setButtons] = useState<TemplateButton[]>(
    editingTemplate?.buttons ?? []
  );
  const [buttonError, setButtonError] = useState<string | null>(null);

  const form = useForm<TemplateWizardValues>({
    resolver: zodResolver(templateWizardSchema),
    defaultValues: editingTemplate
      ? {
          name: editingTemplate.name,
          category: editingTemplate.category,
          language: editingTemplate.language,
          headerType: editingTemplate.headerType,
          headerText: editingTemplate.headerText ?? "",
          body: editingTemplate.body,
          footer: editingTemplate.footer ?? "",
        }
      : {
          name: "",
          category: "Utility",
          language: "English (US)",
          headerType: "none",
          headerText: "",
          body: "Hi {{1}}, your request {{2}} has been updated. Reply here if you need assistance.",
          footer: "",
        },
  });

  const headerType = useWatch({ control: form.control, name: "headerType" });
  const headerText = useWatch({ control: form.control, name: "headerText" });
  const body = useWatch({ control: form.control, name: "body" });
  const footer = useWatch({ control: form.control, name: "footer" });
  const nameValue = useWatch({ control: form.control, name: "name" });
  const category = useWatch({ control: form.control, name: "category" });
  const language = useWatch({ control: form.control, name: "language" });

  const variables = useMemo(() => extractTemplateVariables(body), [body]);

  async function handleNext() {
    if (step === 1) {
      const ok = await form.trigger(["name", "category", "language"]);
      if (!ok) return;
    }
    if (step === 2) {
      const ok = await form.trigger(["headerType", "headerText"]);
      if (!ok) return;
    }
    if (step === 3) {
      const ok = await form.trigger(["body"]);
      if (!ok) return;
    }
    if (step === 4) {
      const err = validateTemplateButtons(buttons);
      if (err) {
        setButtonError(err);
        return;
      }
      setButtonError(null);
    }
    setStep((s) => Math.min(5, s + 1));
  }

  function addButton(type: TemplateButtonType) {
    if (buttons.length >= 3) return;
    setButtons((prev) => [
      ...prev,
      {
        id: `btn-${prev.length + 1}-${type}`,
        type,
        label:
          type === "quick_reply"
            ? "Speak to Support"
            : type === "url"
              ? "View Details"
              : "Call Us",
        value:
          type === "url"
            ? "https://connectflow.example.com"
            : type === "phone"
              ? "+14155550100"
              : undefined,
      },
    ]);
    setButtonError(null);
  }

  function insertNextVariable() {
    const nextNum =
      variables.length > 0 ? Math.max(...variables.map(Number)) + 1 : 1;
    form.setValue("body", `${body} {{${nextNum}}}`);
  }

  function submitFinal(targetStatus: TemplateStatus) {
    const values = form.getValues();
    onSaveTemplate({
      name: values.name,
      category: values.category,
      language: values.language,
      headerType: values.headerType,
      headerText: values.headerText || undefined,
      body: values.body,
      footer: values.footer || undefined,
      ctaLabel: buttons[0]?.label,
      variables,
      estimatedCostPerMessageUsd: getTemplateEstimatedCost(values.category),
      status: targetStatus,
      approvalNote:
        targetStatus === "Pending"
          ? "Submitted in Demo Mode — awaiting Meta Cloud API integration for live review."
          : "Saved locally as a template draft.",
      sampleValues,
      buttons,
    });
    onClose();
  }

  return (
    <div className="space-y-4">
      {/* Stepper */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {STEPS.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num;
          return (
            <span
              key={label}
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-medium",
                active
                  ? "bg-primary text-primary-foreground"
                  : done
                    ? "bg-primary-light text-primary-light-foreground"
                    : "bg-secondary text-muted-foreground"
              )}
            >
              {label}
            </span>
          );
        })}
      </div>

      {/* Step 1: Basic Details */}
      {step === 1 ? (
        <div className="space-y-3.5 py-1">
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Template Name <span className="text-danger">*</span>
            </label>
            <Input
              placeholder="e.g. order_shipping_confirmation"
              {...form.register("name")}
            />
            <p className="text-[11px] text-tertiary">
              Lowercase alphanumeric characters and underscores only.
            </p>
            {form.formState.errors.name ? (
              <p className="text-[11px] text-danger">
                {form.formState.errors.name.message}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Category
              </label>
              <Select {...form.register("category")}>
                <option value="Marketing">Marketing</option>
                <option value="Utility">Utility</option>
                <option value="Authentication">Authentication</option>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Language
              </label>
              <Select {...form.register("language")}>
                <option value="English (US)">English (US)</option>
                <option value="English (UK)">English (UK)</option>
                <option value="English (IN)">English (IN)</option>
                <option value="Spanish">Spanish</option>
                <option value="Arabic">Arabic</option>
              </Select>
            </div>
          </div>
        </div>
      ) : null}

      {/* Step 2: Header Configuration */}
      {step === 2 ? (
        <div className="space-y-4 py-1">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(
              [
                ["none", "No Header"],
                ["text", "Text"],
                ["image", "Image"],
                ["video", "Video"],
                ["document", "Document"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => form.setValue("headerType", val as TemplateHeaderType)}
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer",
                  headerType === val
                    ? "border-primary bg-primary-light/60 text-foreground"
                    : "border-border hover:bg-accent/50 text-muted-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {headerType !== "none" ? (
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                {headerType === "text"
                  ? "Header Text"
                  : `${headerType.toUpperCase()} Sample Label`}
              </label>
              <Input
                placeholder={
                  headerType === "text"
                    ? "e.g. Order Dispatched"
                    : `Sample ${headerType} filename or caption`
                }
                {...form.register("headerText")}
              />
              {form.formState.errors.headerText ? (
                <p className="text-[11px] text-danger">
                  {form.formState.errors.headerText.message}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Step 3: Message Body */}
      {step === 3 ? (
        <div className="grid grid-cols-1 gap-4 py-1 md:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground">
                Message Body <span className="text-danger">*</span>
              </label>
              <button
                type="button"
                onClick={insertNextVariable}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Add Variable
              </button>
            </div>
            <Textarea
              rows={5}
              placeholder="Write your WhatsApp message body..."
              {...form.register("body")}
            />
            <div className="flex items-center justify-between text-[11px] text-tertiary tabular-nums">
              <span>Use {`{{1}}`}, {`{{2}}`} for dynamic values</span>
              <span>{body.length} / 1,024 chars</span>
            </div>
            {form.formState.errors.body ? (
              <p className="text-[11px] text-danger">
                {form.formState.errors.body.message}
              </p>
            ) : null}

            {variables.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                <p className="text-xs font-semibold text-foreground">
                  Sample Variable Values
                </p>
                {variables.map((v) => (
                  <div key={v} className="flex items-center gap-2">
                    <span className="w-12 font-mono text-xs text-muted-foreground">
                      {`{{${v}}}`}
                    </span>
                    <Input
                      value={sampleValues[v] ?? ""}
                      onChange={(e) =>
                        setSampleValues((prev) => ({
                          ...prev,
                          [v]: e.target.value,
                        }))
                      }
                      placeholder={`Sample for {{${v}}}`}
                      className="h-7 text-xs"
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Live Preview</p>
            <TemplatePreview
              headerType={headerType}
              headerText={headerText}
              body={body}
              footer={footer}
              sampleValues={sampleValues}
              buttons={buttons}
            />
          </div>
        </div>
      ) : null}

      {/* Step 4: Footer & Buttons */}
      {step === 4 ? (
        <div className="grid grid-cols-1 gap-4 py-1 md:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Optional Footer
              </label>
              <Input
                placeholder="e.g. Reply STOP to unsubscribe"
                {...form.register("footer")}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">
                  Buttons ({buttons.length}/3)
                </span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={buttons.length >= 3}
                    onClick={() => addButton("quick_reply")}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Plus className="h-3 w-3" /> Quick Reply
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={buttons.length >= 3}
                    onClick={() => addButton("url")}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Plus className="h-3 w-3" /> Website
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={buttons.length >= 3}
                    onClick={() => addButton("phone")}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Plus className="h-3 w-3" /> Phone
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                {buttons.map((btn) => (
                  <div
                    key={btn.id}
                    className="rounded-lg border border-border bg-background/60 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium capitalize text-muted-foreground">
                        {btn.type.replace("_", " ")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setButtons((prev) =>
                            prev.filter((item) => item.id !== btn.id)
                          )
                        }
                        aria-label="Remove button"
                        className="text-tertiary hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Input
                      value={btn.label}
                      onChange={(e) =>
                        setButtons((prev) =>
                          prev.map((item) =>
                            item.id === btn.id
                              ? { ...item, label: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Button label"
                      className="h-7 text-xs"
                    />
                    {btn.type !== "quick_reply" ? (
                      <Input
                        value={btn.value ?? ""}
                        onChange={(e) =>
                          setButtons((prev) =>
                            prev.map((item) =>
                              item.id === btn.id
                                ? { ...item, value: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder={
                          btn.type === "url"
                            ? "https://..."
                            : "+14155550100"
                        }
                        className="h-7 text-xs"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
              {buttonError ? (
                <p className="text-[11px] text-danger">{buttonError}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Live Preview</p>
            <TemplatePreview
              headerType={headerType}
              headerText={headerText}
              body={body}
              footer={footer}
              sampleValues={sampleValues}
              buttons={buttons}
            />
          </div>
        </div>
      ) : null}

      {/* Step 5: Review */}
      {step === 5 ? (
        <div className="grid grid-cols-1 gap-4 py-1 md:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Name</span>
                <span className="font-mono font-semibold text-foreground">
                  {nameValue}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Category</span>
                <span className="font-medium text-foreground">{category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Language</span>
                <span className="text-foreground">{language}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Variables</span>
                <span className="text-foreground">{variables.length}</span>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200/70 bg-primary-light/40 p-3 text-xs space-y-1.5 dark:border-emerald-900/50">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>Validation Passed</span>
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Meta template syntax, naming convention, and character limits are
                valid.
              </p>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-amber-200/70 bg-warning-soft/50 p-3 text-xs dark:border-amber-900/50">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span className="text-muted-foreground leading-relaxed">
                Demo Mode: Actual Meta Cloud API submission and approval status
                sync will run once your WhatsApp Business account is connected.
              </span>
            </div>
          </div>

          <TemplatePreview
            headerType={headerType}
            headerText={headerText}
            body={body}
            footer={footer}
            sampleValues={sampleValues}
            buttons={buttons}
          />
        </div>
      ) : null}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          Back
        </Button>

        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          {step < 5 ? (
            <Button type="button" size="sm" onClick={() => void handleNext()}>
              Continue
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => submitFinal("Draft")}
              >
                Save as Draft
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => submitFinal("Pending")}
              >
                Submit for Review (Demo)
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

