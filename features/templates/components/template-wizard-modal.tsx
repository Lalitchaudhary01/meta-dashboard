"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  Send,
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
  TEMPLATE_LANGUAGES,
  TEMPLATE_LIMITS,
} from "../constants/template.constants";
import type { TemplateSavePayload } from "../hooks/use-templates-manager";
import {
  templateWizardSchema,
  type TemplateWizardValues,
} from "../schemas/template.schema";
import {
  extractTemplateVariables,
  validateTemplateButtons,
} from "../services/template.client.service";
import { cn } from "@/lib/utils";
import type {
  ManagedTemplate,
  TemplateButton,
  TemplateButtonType,
  TemplateHeaderType,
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
  metaConfigured: boolean;
  saving?: boolean;
  onSaveTemplate: (payload: TemplateSavePayload) => Promise<boolean>;
}

export function TemplateWizardModal({
  open,
  onOpenChange,
  editingTemplate,
  metaConfigured,
  saving = false,
  onSaveTemplate,
}: TemplateWizardModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={editingTemplate ? "Edit Message Template" : "Create Message Template"}
      description={
        metaConfigured
          ? "Build a Meta-compliant WhatsApp template, preview variables in real time, and submit for approval."
          : "Build and save templates as local Drafts. Connect Meta Cloud API credentials under Channels to submit for review."
      }
      maxWidthClass="max-w-3xl"
    >
      {open ? (
        <TemplateWizardContent
          key={editingTemplate?.id ?? "new"}
          editingTemplate={editingTemplate}
          metaConfigured={metaConfigured}
          saving={saving}
          onClose={() => onOpenChange(false)}
          onSaveTemplate={onSaveTemplate}
        />
      ) : null}
    </FormModal>
  );
}

function TemplateWizardContent({
  editingTemplate,
  metaConfigured,
  saving,
  onClose,
  onSaveTemplate,
}: {
  editingTemplate?: ManagedTemplate | null;
  metaConfigured: boolean;
  saving: boolean;
  onClose: () => void;
  onSaveTemplate: (payload: TemplateSavePayload) => Promise<boolean>;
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
          language: "en_US",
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
  const missingSampleVars = useMemo(
    () => variables.filter((v) => !(sampleValues[v] ?? "").trim()),
    [variables, sampleValues]
  );

  const languageOptions = useMemo(() => {
    const known = TEMPLATE_LANGUAGES.some(
      (l) => l.code === language || l.label === language
    );
    if (!known && language) {
      return [...TEMPLATE_LANGUAGES, { code: language, label: language }];
    }
    return TEMPLATE_LANGUAGES;
  }, [language]);

  async function handleNext() {
    if (step === 1) {
      const ok = await form.trigger(["name", "category", "language"]);
      if (!ok) return;
    }
    if (step === 2) {
      const ok = await form.trigger(["headerType", "headerText"]);
      if (!ok) return;
      if (headerType === "text" && !headerText.trim()) {
        form.setError("headerText", {
          type: "manual",
          message: "Header text is required when header type is Text",
        });
        return;
      }
    }
    if (step === 3) {
      const ok = await form.trigger(["body"]);
      if (!ok) return;
    }
    if (step === 4) {
      const ok = await form.trigger(["footer"]);
      if (!ok) return;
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
    if (buttons.length >= TEMPLATE_LIMITS.MAX_BUTTONS) return;
    setButtons((prev) => [
      ...prev,
      {
        id: `btn-${Date.now()}-${prev.length + 1}`,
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
    form.setValue("body", `${body} {{${nextNum}}}`, { shouldValidate: true });
  }

  async function submitFinal(submitAfterCreate: boolean) {
    const valid = await form.trigger();
    if (!valid) return;
    const btnErr = validateTemplateButtons(buttons);
    if (btnErr) {
      setButtonError(btnErr);
      setStep(4);
      return;
    }

    const values = form.getValues();
    const ok = await onSaveTemplate({
      name: values.name,
      category: values.category,
      language: values.language,
      headerType: values.headerType,
      headerText: values.headerText || undefined,
      body: values.body,
      footer: values.footer || undefined,
      buttons,
      sampleValues,
      whatsappAccountId: editingTemplate?.whatsappAccountId ?? null,
      submitAfterCreate,
    });
    if (ok) {
      onClose();
    }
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
            <button
              key={label}
              type="button"
              onClick={() => setStep(num)}
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : done
                    ? "bg-primary-light text-primary-light-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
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
            <div className="flex items-center justify-between text-[11px] text-tertiary">
              <span>Lowercase alphanumeric characters and underscores only.</span>
              <span className="tabular-nums">
                {nameValue.length} / {TEMPLATE_LIMITS.NAME_MAX}
              </span>
            </div>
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
                <option value="Utility">Utility</option>
                <option value="Marketing">Marketing</option>
                <option value="Authentication">Authentication</option>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Language
              </label>
              <Select {...form.register("language")}>
                {languageOptions.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} ({lang.code})
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>
      ) : null}

      {/* Step 2: Header Configuration */}
      {step === 2 ? (
        <div className="grid grid-cols-1 gap-4 py-1 md:grid-cols-2">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                  onClick={() =>
                    form.setValue("headerType", val as TemplateHeaderType)
                  }
                  className={cn(
                    "rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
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
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-foreground">
                    {headerType === "text"
                      ? "Header Text *"
                      : `${headerType.toUpperCase()} Sample Handle / Label`}
                  </label>
                  <span className="text-[11px] text-tertiary tabular-nums">
                    {headerText.length} / {TEMPLATE_LIMITS.HEADER_TEXT_MAX}
                  </span>
                </div>
                <Input
                  placeholder={
                    headerType === "text"
                      ? "e.g. Order Dispatched"
                      : `Sample ${headerType} handle or caption`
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
              <span>Sequential placeholders: {`{{1}}`}, {`{{2}}`}</span>
              <span>
                {body.length} / {TEMPLATE_LIMITS.BODY_MAX} chars
              </span>
            </div>
            {form.formState.errors.body ? (
              <p className="text-[11px] text-danger">
                {form.formState.errors.body.message}
              </p>
            ) : null}

            {variables.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-foreground">
                    Example Variable Values
                  </p>
                  {missingSampleVars.length > 0 ? (
                    <span className="text-[10.5px] font-medium text-warning">
                      Required for Meta submission
                    </span>
                  ) : null}
                </div>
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
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-foreground">
                  Optional Footer
                </label>
                <span className="text-[11px] text-tertiary tabular-nums">
                  {footer.length} / {TEMPLATE_LIMITS.FOOTER_MAX}
                </span>
              </div>
              <Input
                placeholder="e.g. Reply STOP to unsubscribe"
                {...form.register("footer")}
              />
              {form.formState.errors.footer ? (
                <p className="text-[11px] text-danger">
                  {form.formState.errors.footer.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">
                  Buttons ({buttons.length}/{TEMPLATE_LIMITS.MAX_BUTTONS})
                </span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={buttons.length >= TEMPLATE_LIMITS.MAX_BUTTONS}
                    onClick={() => addButton("quick_reply")}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Plus className="h-3 w-3" /> Quick Reply
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={buttons.length >= TEMPLATE_LIMITS.MAX_BUTTONS}
                    onClick={() => addButton("url")}
                    className="h-7 px-2 text-[11px]"
                  >
                    <Plus className="h-3 w-3" /> Website
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={buttons.length >= TEMPLATE_LIMITS.MAX_BUTTONS}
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
                      maxLength={TEMPLATE_LIMITS.BUTTON_LABEL_MAX}
                      onChange={(e) =>
                        setButtons((prev) =>
                          prev.map((item) =>
                            item.id === btn.id
                              ? { ...item, label: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Button label (max 25 chars)"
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
              <div className="flex justify-between">
                <span className="text-muted-foreground">Buttons</span>
                <span className="text-foreground">{buttons.length}</span>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200/70 bg-primary-light/40 p-3 text-xs space-y-1.5 dark:border-emerald-900/50">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>Schema & Syntax Valid</span>
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Naming, variable sequencing, character limits, and buttons pass
                Meta Cloud API rules.
              </p>
            </div>

            {!metaConfigured ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200/70 bg-warning-soft/50 p-3 text-xs dark:border-amber-900/50">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <span className="text-muted-foreground leading-relaxed">
                  Meta Cloud API credentials are not configured yet. You can save
                  this template as a local <strong>Draft</strong> now, and submit
                  once your WABA account is connected.
                </span>
              </div>
            ) : missingSampleVars.length > 0 ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200/70 bg-warning-soft/50 p-3 text-xs dark:border-amber-900/50">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <span className="text-muted-foreground leading-relaxed">
                  Add example values in Step 3 for{" "}
                  {missingSampleVars.map((v) => `{{${v}}}`).join(", ")} before
                  submitting to Meta review.
                </span>
              </div>
            ) : null}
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
          disabled={step === 1 || saving}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          Back
        </Button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={onClose}
          >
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
                disabled={saving}
                onClick={() => void submitFinal(false)}
              >
                {saving ? "Saving..." : "Save as Draft"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={
                  saving || !metaConfigured || missingSampleVars.length > 0
                }
                onClick={() => void submitFinal(true)}
                className="gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {metaConfigured ? "Save & Submit to Meta" : "Meta API Required"}
                </span>
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
