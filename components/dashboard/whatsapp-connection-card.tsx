"use client";

import { useState } from "react";
import { ArrowRight, MessageSquare, Phone, Server } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { WhatsAppConnectDialog } from "@/components/shared/whatsapp-connect-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { WhatsAppConnectionState } from "@/types/dashboard";

interface WhatsAppConnectionCardProps {
  connection: WhatsAppConnectionState;
}

export function WhatsAppConnectionCard({
  connection,
}: WhatsAppConnectionCardProps) {
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <>
      <Card className="hover:border-foreground/15">
        <CardContent className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
              <MessageSquare
                className="h-4 w-4"
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
                  Connect your WhatsApp Business Account
                </h2>
                <StatusBadge
                  label={connection.statusLabel}
                  tone={connection.connected ? "success" : "warning"}
                />
              </div>
              <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                Connect the official Meta WhatsApp Cloud API to start managing
                conversations and campaigns.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-background/70 px-3.5 py-2 text-xs sm:grid-cols-3 sm:gap-5">
              <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                <span className="text-[11px] text-tertiary">
                  Connection status
                </span>
                <span className="font-medium text-foreground">
                  {connection.statusLabel}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-tertiary">
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  Phone number
                </span>
                <span className="font-medium text-muted-foreground">
                  {connection.phoneNumber}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-tertiary">
                  <Server className="h-3 w-3" aria-hidden="true" />
                  API status
                </span>
                <span className="font-medium text-muted-foreground">
                  {connection.apiStatus}
                </span>
              </div>
            </div>

            <Button
              size="sm"
              onClick={() => setDialogOpen(true)}
              className="h-8 shrink-0 gap-1.5 px-3.5 text-xs font-medium"
            >
              <span>Connect WhatsApp</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </CardContent>
      </Card>

      <WhatsAppConnectDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </>
  );
}
