"use client";

import type { ReactNode } from "react";
import { CheckCircle2, Clock, MessageSquare, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";

interface WhatsAppConnectDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
}

const SETUP_STEPS = [
  "Connect Meta Business Portfolio & verify business identity",
  "Link an official WhatsApp Business phone number",
  "Configure Cloud API webhook secret & delivery callbacks",
] as const;

export function WhatsAppConnectDialog({
  open,
  onOpenChange,
  trigger,
}: WhatsAppConnectDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent>
        <DialogHeader>
          <div className="mb-2 flex items-center justify-between pr-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light text-primary">
              <MessageSquare className="h-4.5 w-4.5" />
            </div>
            <StatusBadge label="Not Connected" tone="warning" />
          </div>
          <DialogTitle>Connect WhatsApp Business Account</DialogTitle>
          <DialogDescription>
            Official Meta WhatsApp Cloud API integration will be configured in
            a later phase. Current workspace metrics are demonstration data.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-lg border border-border bg-background p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Connection status</span>
            <span className="font-medium text-foreground">Not Connected</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Phone number</span>
            <span className="font-medium text-muted-foreground">
              Not configured
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Cloud API status</span>
            <span className="font-medium text-muted-foreground">
              Not configured
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground">
            Upcoming Phase 2 onboarding steps
          </p>
          <ul className="space-y-2 text-xs text-muted-foreground">
            {SETUP_STEPS.map((step) => (
              <li key={step} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
          <span>
            No credentials are stored yet. Meta Embedded Signup will launch
            here once channel setup is enabled.
          </span>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange?.(false)}
          >
            Close
          </Button>
          <Button size="sm" disabled className="gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Available in Phase 2
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

