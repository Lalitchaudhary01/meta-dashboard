"use client";

import { useState } from "react";
import { BookOpen, Check, Copy, Info, Terminal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/providers/toast-provider";

interface DocSnippet {
  id: string;
  method: "POST" | "GET" | "WEBHOOK";
  endpoint: string;
  title: string;
  description: string;
  code: string;
}

const DOC_SNIPPETS: readonly DocSnippet[] = [
  {
    id: "send-template",
    method: "POST",
    endpoint: "/v1/messages/send-template",
    title: "Send Approved Template Message",
    description:
      "Dispatch an approved WhatsApp Business template message to an opted-in contact.",
    code: `curl -X POST "https://api.connectflow.demo/v1/messages/send-template" \\
  -H "Authorization: Bearer <YOUR_DEMO_API_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "to": "+15550194820",
    "templateName": "order_shipped_update",
    "languageCode": "en_US",
    "variables": ["Aarav", "ORD-88241"]
  }'`,
  },
  {
    id: "upsert-contact",
    method: "POST",
    endpoint: "/v1/contacts",
    title: "Create or Update Contact",
    description:
      "Sync CRM customer attributes, tags, and explicit WhatsApp opt-in consent.",
    code: `curl -X POST "https://api.connectflow.demo/v1/contacts" \\
  -H "Authorization: Bearer <YOUR_DEMO_API_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Priya Sharma",
    "phone": "+919820011223",
    "tags": ["vip", "repeat-buyer"],
    "optIn": true
  }'`,
  },
  {
    id: "verify-webhook",
    method: "WEBHOOK",
    endpoint: "X-ConnectFlow-Signature-256",
    title: "Verify Incoming Webhook Signatures",
    description:
      "Validate HMAC-SHA256 headers before processing delivery status callbacks.",
    code: `import crypto from "node:crypto";

export function verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string) {
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
}`,
  },
];

export function ApiDocsTab() {
  const { toast } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (snippet: DocSnippet) => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopiedId(snippet.id);
      toast({
        title: "Snippet copied",
        description: `Copied ${snippet.title} example.`,
        tone: "success",
      });
    } catch {
      toast({
        title: "Copy failed",
        description: "Select the code block text to copy manually.",
        tone: "info",
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Info className="h-4 w-4" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-foreground">
              ConnectFlow REST &amp; Webhook Reference (Non-Operational Demo)
            </h3>
            <Badge variant="outline" className="text-[10px]">
              Phase 2 Gateway Preview
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            The endpoints and examples below illustrate the planned ConnectFlow
            developer contract. Base domain{" "}
            <span className="font-mono">api.connectflow.demo</span> is a
            non-routable preview placeholder.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {DOC_SNIPPETS.map((item) => (
          <Card
            key={item.id}
            className="overflow-hidden border border-border bg-card p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {item.method}
                  </Badge>
                  <code className="font-mono text-xs font-semibold text-foreground">
                    {item.endpoint}
                  </code>
                </div>
                <h4 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <BookOpen className="h-3.5 w-3.5 text-primary" />
                  {item.title}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {item.description}
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleCopy(item)}
              >
                {copiedId === item.id ? (
                  <Check className="mr-1.5 h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                {copiedId === item.id ? "Copied" : "Copy"}
              </Button>
            </div>

            <div className="mt-3 overflow-x-auto rounded-lg border border-border bg-muted/40 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                <Terminal className="h-3 w-3" />
                Example Payload
              </div>
              <pre className="font-mono text-[11px] leading-relaxed text-foreground">
                <code>{item.code}</code>
              </pre>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
