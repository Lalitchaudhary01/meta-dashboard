import { NextRequest, NextResponse } from "next/server";

import { logStructured } from "@/lib/observability/logger";
import { isDatabaseConfigured } from "@/lib/prisma";
import {
  enqueueIdempotentJob,
  isRedisConfigured,
  QUEUE_NAMES,
} from "@/server/queue";
import { recordAndCheckDuplicateWebhookEvent } from "@/server/queue/processors";
import { checkRateLimitDistributed } from "@/server/middleware/rate-limit";
import {
  applyMetaStatusWebhookUpdate,
  getWebhookAppSecret,
  processInboundWebhookMessage,
  resolveWhatsAppAccountFromWebhook,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
  type MetaWebhookPayload,
} from "@/server/integrations/whatsapp";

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

const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024; // 1 MB cap

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rate = await checkRateLimitDistributed(`webhook:meta:${ip}`, 300, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429 }
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json(
      { error: "Webhook payload too large" },
      { status: 413 }
    );
  }

  const appSecret = getWebhookAppSecret();
  if (!appSecret) {
    return NextResponse.json(
      {
        error: "WhatsApp webhook signature secret is not configured.",
        code: "NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  // Read exact raw body bytes BEFORE JSON parsing for HMAC-SHA256 verification
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json(
      { error: "Webhook payload too large" },
      { status: 413 }
    );
  }
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaWebhookSignature(rawBody, signature, appSecret)) {
    logStructured("warn", "whatsapp.webhook_invalid_signature", { ip });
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

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON webhook payload" },
      { status: 400 }
    );
  }

  const entries = payload.entry ?? [];
  const redisEnabled = isRedisConfigured();
  let acceptedEvents = 0;

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const val = change.value;
      if (!val) continue;

      const waAccount = await resolveWhatsAppAccountFromWebhook({
        wabaId: entry.id,
        phoneNumberId: val.metadata?.phone_number_id,
      });
      if (!waAccount) continue;

      const contactNamesByWaId = new Map<string, string>();
      for (const c of val.contacts ?? []) {
        if (c.wa_id && c.profile?.name) {
          contactNamesByWaId.set(c.wa_id, c.profile.name);
        }
      }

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

        if (redisEnabled) {
          await enqueueIdempotentJob(
            QUEUE_NAMES.MESSAGE_STATUS,
            "status-update",
            {
              organizationId: waAccount.organizationId,
              eventId: dedup.eventId,
              externalEventId: externalId,
              statusEvent: st,
            },
            externalId
          );
        } else {
          await applyMetaStatusWebhookUpdate({
            organizationId: waAccount.organizationId,
            eventId: dedup.eventId,
            statusEvent: st,
          });
        }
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

        const contactName = contactNamesByWaId.get(msg.from);

        if (redisEnabled) {
          await enqueueIdempotentJob(
            QUEUE_NAMES.WEBHOOKS,
            "inbound-message",
            {
              organizationId: waAccount.organizationId,
              whatsappAccountId: waAccount.id,
              eventId: dedup.eventId,
              contactName,
              message: msg,
            },
            externalId
          );
        } else {
          await processInboundWebhookMessage({
            organizationId: waAccount.organizationId,
            whatsappAccountId: waAccount.id,
            eventId: dedup.eventId,
            contactName,
            message: msg,
          });
        }
      }
    }
  }

  return NextResponse.json(
    {
      received: true,
      acceptedEvents,
      queued: redisEnabled,
    },
    { status: 200 }
  );
}
