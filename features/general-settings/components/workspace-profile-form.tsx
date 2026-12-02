"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, ImageIcon, Trash2, Upload } from "lucide-react";
import { useForm } from "react-hook-form";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/providers/toast-provider";
import {
  workspaceProfileSchema,
  type WorkspaceProfileFormValues,
} from "../schemas/settings.schema";
import type { WorkspaceProfileSettings } from "@/types/settings";

interface WorkspaceProfileFormProps {
  profile: WorkspaceProfileSettings;
  onSave: (next: WorkspaceProfileSettings) => Promise<void> | void;
}

export function WorkspaceProfileForm({
  profile,
  onSave,
}: WorkspaceProfileFormProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(
    profile.logoDataUrl
  );
  const [logoDirty, setLogoDirty] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<WorkspaceProfileFormValues>({
    resolver: zodResolver(workspaceProfileSchema),
    values: {
      workspaceName: profile.workspaceName,
      companyLegalName: profile.companyLegalName,
      companyEmail: profile.companyEmail,
      companyPhone: profile.companyPhone,
      websiteUrl: profile.websiteUrl,
      businessDescription: profile.businessDescription,
    },
  });

  const hasUnsavedChanges = isDirty || logoDirty;

  const handleLogoUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      toast({
        title: "Logo file too large",
        description: "Please choose an image smaller than 512 KB for demo storage.",
        tone: "danger",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoPreview(reader.result);
        setLogoDirty(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoPreview(null);
    setLogoDirty(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleCancel = () => {
    reset({
      workspaceName: profile.workspaceName,
      companyLegalName: profile.companyLegalName,
      companyEmail: profile.companyEmail,
      companyPhone: profile.companyPhone,
      websiteUrl: profile.websiteUrl,
      businessDescription: profile.businessDescription,
    });
    setLogoPreview(profile.logoDataUrl);
    setLogoDirty(false);
  };

  const onSubmit = async (values: WorkspaceProfileFormValues) => {
    await onSave({
      ...values,
      logoDataUrl: logoPreview,
    });
    setLogoDirty(false);
    reset(values);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <SettingsSectionCard
        title="Workspace Profile"
        description="Manage how your business and workspace appear across ConnectFlow."
        headerRight={
          hasUnsavedChanges ? (
            <Badge variant="warning">Unsaved changes</Badge>
          ) : null
        }
        footer={
          <>
            <span className="text-[11px] text-muted-foreground">
              {hasUnsavedChanges
                ? "You have unsaved workspace profile changes."
                : "Profile settings are up to date."}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasUnsavedChanges}
                onClick={handleCancel}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!hasUnsavedChanges || isSubmitting}
              >
                Save Changes
              </Button>
            </div>
          </>
        }
      >
        <div className="space-y-5">
          {/* Logo Upload */}
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-card">
                {logoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreview}
                    alt="Workspace logo preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Building2 className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              <div>
                <p className="text-xs font-medium text-foreground">
                  Company Logo
                </p>
                <p className="text-[11px] text-muted-foreground">
                  PNG, JPG, or SVG under 512 KB. Stored in local demo preview.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleLogoUpload}
                aria-label="Upload company logo"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                {logoPreview ? (
                  <ImageIcon className="mr-1.5 h-3.5 w-3.5" />
                ) : (
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                )}
                Upload Logo
              </Button>
              {logoPreview ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:text-danger"
                  onClick={handleRemoveLogo}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Remove Logo
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="ws-name"
                className="text-xs font-medium text-foreground"
              >
                Workspace Name
              </label>
              <Input id="ws-name" {...register("workspaceName")} />
              {errors.workspaceName ? (
                <p className="text-xs text-danger">
                  {errors.workspaceName.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ws-legal"
                className="text-xs font-medium text-foreground"
              >
                Company Legal Name
              </label>
              <Input id="ws-legal" {...register("companyLegalName")} />
              {errors.companyLegalName ? (
                <p className="text-xs text-danger">
                  {errors.companyLegalName.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ws-email"
                className="text-xs font-medium text-foreground"
              >
                Company Email
              </label>
              <Input id="ws-email" type="email" {...register("companyEmail")} />
              {errors.companyEmail ? (
                <p className="text-xs text-danger">
                  {errors.companyEmail.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ws-phone"
                className="text-xs font-medium text-foreground"
              >
                Company Phone Number
              </label>
              <Input id="ws-phone" {...register("companyPhone")} />
              {errors.companyPhone ? (
                <p className="text-xs text-danger">
                  {errors.companyPhone.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="ws-website"
                className="text-xs font-medium text-foreground"
              >
                Website URL
              </label>
              <Input id="ws-website" {...register("websiteUrl")} />
              {errors.websiteUrl ? (
                <p className="text-xs text-danger">
                  {errors.websiteUrl.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="ws-description"
                className="text-xs font-medium text-foreground"
              >
                Business Description
              </label>
              <Textarea
                id="ws-description"
                rows={3}
                {...register("businessDescription")}
              />
              {errors.businessDescription ? (
                <p className="text-xs text-danger">
                  {errors.businessDescription.message}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </SettingsSectionCard>
    </form>
  );
}

