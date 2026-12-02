import { NextRequest, NextResponse } from "next/server";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { enqueueIdempotentJob, QUEUE_NAMES } from "@/server/queue";
import { recordAndCheckDuplicateWebhookEvent } from "@/server/queue/processors";
import { checkRateLimit } from "@/server/middleware/rate-limit";
import {
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from "@/server/integrations/meta-whatsapp.service";

interface MetaWebhookEntry {
  id: string; // WABA ID
  changes?: Array<{
    field?: string;
    value?: {
      statuses?: Array<{
        id: string;
        status: "sent" | "delivered" | "read" | "failed";
        timestamp?: string;
        errors?: Array<{ code?: number; title?: string }>;
      }>;
      messages?: Array<{
        id: string;
        from: string;
        type: string;
        timestamp?: string;
        text?: { body?: string };
      }>;
    };
  }>;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const challenge = verifyMetaWebhookChallenge({
    mode: searchParams.get("hub.mode"),
    token: searchParams.get("hub.verify_token"),
    challenge: searchParams.get("hub.challenge"),
  });

  if (!challenge) {
    return NextResponse.json({ error: "Verification failed" }, { status: 403 });
  }

  return new NextResponse(challenge, { status: 200 });
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  const rate = checkRateLimit(`webhook:meta:${ip}`, 300, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid X-Hub-Signature-256 header" },
      { status: 401 }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }

  const payload = JSON.parse(rawBody) as { entry?: MetaWebhookEntry[] };
  const entries = payload.entry ?? [];
  let acceptedEvents = 0;

  for (const entry of entries) {
    const waAccount = await prisma.whatsAppAccount.findFirst({
      where: { wabaId: entry.id },
      select: { id: true, organizationId: true },
    });
    if (!waAccount) continue;

    for (const change of entry.changes ?? []) {
      const val = change.value;
      if (!val) continue;

      for (const st of val.statuses ?? []) {
        const externalId = `status:${st.id}:${st.status}`;
        const dedup = await recordAndCheckDuplicateWebhookEvent({
          organizationId: waAccount.organizationId,
          source: "meta_whatsapp",
          externalEventId: externalId,
          eventType: `message.${st.status}`,
          payload: st as unknown as Record<string, unknown>,
        });

        if (dedup.duplicate) continue;
        acceptedEvents += 1;

        await enqueueIdempotentJob(
          QUEUE_NAMES.MESSAGE_STATUS,
          "status-update",
          {
            organizationId: waAccount.organizationId,
            externalEventId: externalId,
            metaMessageId: st.id,
            status: st.status.toUpperCase(),
            errorCode: st.errors?.[0]?.code
              ? String(st.errors[0].code)
              : undefined,
            errorMessage: st.errors?.[0]?.title,
          },
          externalId
        );
      }

      for (const msg of val.messages ?? []) {
        const externalId = `inbound:${msg.id}`;
        const dedup = await recordAndCheckDuplicateWebhookEvent({
          organizationId: waAccount.organizationId,
          source: "meta_whatsapp",
          externalEventId: externalId,
          eventType: "message.received",
          payload: msg as unknown as Record<string, unknown>,
        });

        if (dedup.duplicate) continue;
        acceptedEvents += 1;

        await enqueueIdempotentJob(
          QUEUE_NAMES.WEBHOOKS,
          "inbound-message",
          {
            organizationId: waAccount.organizationId,
            whatsappAccountId: waAccount.id,
            eventId: dedup.eventId,
            message: msg,
          },
          externalId
        );
      }
    }
  }

  return NextResponse.json({ received: true, acceptedEvents }, { status: 200 });
}

