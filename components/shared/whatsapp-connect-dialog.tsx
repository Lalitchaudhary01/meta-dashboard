"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";

import { createWhatsAppAccountAction } from "@/features/whatsapp-accounts/actions/create-whatsapp-account.action";
import { WhatsAppSetupWizard } from "@/features/whatsapp-accounts/components/whatsapp-setup-wizard";
import { useToast } from "@/providers/toast-provider";

interface WhatsAppConnectDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
}

export function WhatsAppConnectDialog({
  open,
  onOpenChange,
  trigger,
}: WhatsAppConnectDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [internalOpen, setInternalOpen] = useState(false);

  const isControlled = open !== undefined;
  const resolvedOpen = isControlled ? open : internalOpen;
  const handleOpenChange = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  return (
    <>
      {trigger ? (
        <span onClick={() => handleOpenChange(true)}>{trigger}</span>
      ) : null}
      <WhatsAppSetupWizard
        open={resolvedOpen}
        onOpenChange={handleOpenChange}
        onComplete={async (payload) => {
          const res = await createWhatsAppAccountAction(payload);
          if (res.success && res.data) {
            toast({
              title:
                res.data.status === "CONNECTED"
                  ? "WhatsApp account connected"
                  : `Saved (${res.data.status})`,
              description:
                res.data.error ??
                `${payload.businessName} registered in PostgreSQL.`,
              tone: res.data.status === "CONNECTED" ? "success" : "warning",
            });
            router.refresh();
          } else {
            toast({
              title: "Connection failed",
              description: res.error ?? "Unable to connect WhatsApp account.",
              tone: "danger",
            });
          }
          return res;
        }}
      />
    </>
  );
}
