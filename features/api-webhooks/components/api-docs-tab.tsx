"use client";

import { useState } from "react";
import { BookOpen, Check, Copy, ExternalLink, Info, Terminal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/providers/toast-provider";
import {
  CONNECTFLOW_API_SCOPES,
  CONNECTFLOW_WEBHOOK_EVENT_CATALOG,
} from "../constants/webhook-events";

interface DocSnippet {
  id: string;
  method: "POST" | "GET" | "PATCH" | "WEBHOOK";
  endpoint: string;
  scope: string;
  title: string;
  description: string;
  code: string;
}

const DOC_SNIPPETS: readonly DocSnippet[] = [
  {
    id: "create-contact",
    method: "POST",
    endpoint: "/api/v1/contacts",
    scope: "contacts.write",
    title: "Create Contact",
    description:
      "Create an organization-scoped contact with E.164 phone normalization, tags, and opt-in status.",
    code: `curl -X POST "https://your-domain.com/api/v1/contacts" \\
  -H "Authorization: Bearer cf_live_<YOUR_API_KEY>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Priya Sharma",
    "countryCode": "+91",
    "phone": "9820011223",
    "email": "priya@example.com",
    "tagsText": "vip,repeat-buyer",
    "optInStatus": "opted_in",
    "optInSource": "Checkout API"
  }'`,
  },
  {
    id: "send-message",
    method: "POST",
    endpoint: "/api/v1/messages",
    scope: "messages.send",
    title: "Send WhatsApp Template or Text Message",
    description:
      "Dispatch an approved template or session text message through WhatsApp Cloud API with quota & 24h window enforcement.",
    code: `curl -X POST "https://your-domain.com/api/v1/messages" \\
  -H "Authorization: Bearer cf_live_<YOUR_API_KEY>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "contactId": "00000000-0000-4000-8000-000000000001",
    "type": "TEMPLATE",
    "templateId": "00000000-0000-4000-8000-000000000002",
    "bodyParameters": ["Priya", "ORD-88241"]
  }'`,
  },
  {
    id: "list-templates",
    method: "GET",
    endpoint: "/api/v1/templates",
    scope: "templates.read",
    title: "List Meta-Approved Templates",
    description: "Retrieve paginated APPROVED WhatsApp templates with language and category filtering.",
    code: `curl -X GET "https://your-domain.com/api/v1/templates?page=1&pageSize=20" \\
  -H "Authorization: Bearer cf_live_<YOUR_API_KEY>"`,
  },
  {
    id: "verify-webhook",
    method: "WEBHOOK",
    endpoint: "X-ConnectFlow-Signature-256",
    scope: "t=<unix>,v1=<hex>",
    title: "Verify Timestamped Webhook Signature (Node.js)",
    description:
      "Validate both HMAC-SHA256 digest and timestamp freshness (+/-300s) before accepting inbound ConnectFlow webhook deliveries.",
    code: `import crypto from "node:crypto";

export function verifyConnectFlowWebhook(
  rawBody: string,
  signatureHeader: string | null,
  signingSecret: string,
  toleranceSeconds = 300
): boolean {
  if (!signatureHeader || !signingSecret) return false;
  const parts = signatureHeader.split(",").map((p) => p.trim());
  const ts = parts.find((p) => p.startsWith("t="))?.slice(2);
  const sig = parts.find((p) => p.startsWith("v1="))?.slice(3);
  if (!ts || !sig) return false;

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > toleranceSeconds) {
    return false; // Reject stale replay attempts
  }

  const expected = crypto.createHmac("sha256", signingSecret).update(\`\${ts}.\${rawBody}\`, "utf8").digest("hex");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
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
        description: `Copied ${snippet.title} snippet.`,
        tone: "success",
      });
    } catch {
      toast({
        title: "Copy manually",
        description: "Select the code block text to copy.",
        tone: "info",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Info className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-semibold text-foreground">
                ConnectFlow Public REST API v1 &amp; Signed Webhooks
              </h3>
              <Badge variant="outline" className="font-mono text-[10px]">
                OpenAPI 3.1
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              All <code className="font-mono">/api/v1/*</code> endpoints enforce scoped{" "}
              <code className="font-mono">Bearer cf_live_...</code> authentication, rate limits
              (120 req/min per key), plan quotas, and organization isolation.
            </p>
          </div>
        </div>
        <Button asChild type="button" variant="outline" size="sm">
          <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
            View OpenAPI Spec
          </a>
        </Button>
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
                  <Badge variant="default" className="font-mono text-[10px]">
                    {item.scope}
                  </Badge>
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
                Example
              </div>
              <pre className="font-mono text-[11px] leading-relaxed text-foreground">
                <code>{item.code}</code>
              </pre>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border border-border bg-card p-4 space-y-2">
          <h4 className="text-xs font-semibold text-foreground">Available API Scopes</h4>
          <div className="divide-y divide-border text-xs">
            {CONNECTFLOW_API_SCOPES.map((s) => (
              <div key={s.id} className="flex items-start justify-between gap-3 py-2">
                <code className="font-mono text-[11px] font-medium text-foreground">{s.label}</code>
                <span className="text-right text-[11px] text-muted-foreground">{s.description}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="border border-border bg-card p-4 space-y-2">
          <h4 className="text-xs font-semibold text-foreground">Webhook Event Catalog</h4>
          <div className="max-h-72 overflow-y-auto divide-y divide-border pr-1 text-xs">
            {CONNECTFLOW_WEBHOOK_EVENT_CATALOG.map((evt) => (
              <div key={evt.id} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-[11px] font-medium text-foreground">{evt.id}</code>
                  <Badge variant="outline" className="text-[10px]">{evt.category}</Badge>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{evt.description}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
