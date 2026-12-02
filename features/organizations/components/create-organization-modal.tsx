"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";

import { FormModal } from "@/components/shared/form-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/providers/toast-provider";
import { createOrganizationAction } from "../actions/organization.action";

interface CreateOrganizationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateOrganizationModal({
  open,
  onOpenChange,
}: CreateOrganizationModalProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await createOrganizationAction({
        name,
        legalName: legalName || undefined,
        email: email || undefined,
      });
      if (!result.success) {
        setError(result.error ?? "Could not create organization.");
        return;
      }

      toast({
        title: "Organization created",
        description: `Switched active workspace to ${name}.`,
        tone: "success",
      });
      setName("");
      setLegalName("");
      setEmail("");
      onOpenChange(false);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Create Organization"
      description="Create an isolated tenant organization with default ADMIN, MANAGER, AGENT, and ANALYST roles."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="create-org-name"
            className="text-xs font-medium text-foreground"
          >
            Organization Name
          </label>
          <div className="relative">
            <Building2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="create-org-name"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme Support EMEA"
              className="pl-8"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-org-legal"
            className="text-xs font-medium text-foreground"
          >
            Company Legal Name (optional)
          </label>
          <Input
            id="create-org-legal"
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="Acme Support EMEA Ltd."
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-org-email"
            className="text-xs font-medium text-foreground"
          >
            Organization Email (optional)
          </label>
          <Input
            id="create-org-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Defaults to your work email"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            {submitting ? "Creating..." : "Create & Switch"}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

