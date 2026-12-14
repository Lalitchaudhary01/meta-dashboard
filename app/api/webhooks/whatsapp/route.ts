import { NextRequest, NextResponse } from "next/server";

import { logStructured } from "@/lib/observability/logger";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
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

const SUPPORTED_STATUS_EVENTS = new Set(["sent", "delivered", "read", "failed"]);

async function resolveTargetFromWebhook(params: {
  wabaId?: string;
  phoneNumberId?: string;
}): Promise<{ organizationId: string; whatsappAccountId?: string } | null> {
  if (params.wabaId || params.phoneNumberId) {
    const account = await resolveWhatsAppAccountFromWebhook({
      wabaId: params.wabaId ?? "",
      phoneNumberId: params.phoneNumberId,
    });
    if (account) {
      return {
        organizationId: account.organizationId,
        whatsappAccountId: account.id,
      };
    }
  }

  const envWabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const envPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const matchesEnvWaba = Boolean(envWabaId && params.wabaId === envWabaId);
  const matchesEnvPhone = Boolean(
    envPhoneNumberId && params.phoneNumberId === envPhoneNumberId
  );

  if (!matchesEnvWaba && !matchesEnvPhone) {
    return null;
  }

  const org =
    (await prisma.organization.findFirst({
      where: { slug: "connectflow-dev", status: "ACTIVE" },
      select: { id: true },
    })) ??
    (await prisma.organization.findFirst({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }));

  return org ? { organizationId: org.id } : null;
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

  return new NextResponse(challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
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
  const rawBytes = Buffer.from(await request.arrayBuffer());
  if (rawBytes.byteLength > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json(
      { error: "Webhook payload too large" },
      { status: 413 }
    );
  }
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaWebhookSignature(rawBytes, signature, appSecret)) {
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
    payload = JSON.parse(rawBytes.toString("utf8")) as MetaWebhookPayload;
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON webhook payload" },
      { status: 400 }
    );
  }

  if (payload.object && payload.object !== "whatsapp_business_account") {
    return NextResponse.json(
      { received: true, acceptedEvents: 0, queued: false },
      { status: 200 }
    );
  }

  const entries = payload.entry ?? [];
  const redisEnabled = isRedisConfigured();
  let acceptedEvents = 0;

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const val = change.value;
      if (!val) continue;

      const target = await resolveTargetFromWebhook({
        wabaId: entry.id,
        phoneNumberId: val.metadata?.phone_number_id,
      });
      if (!target) {
        logStructured("warn", "whatsapp.webhook_unmatched_account", {
          wabaId: entry.id,
          phoneNumberId: val.metadata?.phone_number_id ?? null,
        });
        continue;
      }

      const contactNamesByWaId = new Map<string, string>();
      for (const c of val.contacts ?? []) {
        if (c.wa_id && c.profile?.name) {
          contactNamesByWaId.set(c.wa_id, c.profile.name);
        }
      }

      for (const st of val.statuses ?? []) {
        if (!st?.id || !st?.status) continue;
        const normalizedStatus = st.status.trim().toLowerCase();
        if (!SUPPORTED_STATUS_EVENTS.has(normalizedStatus)) continue;

        const externalId = `status:${st.id}:${normalizedStatus}`;
        const dedup = await recordAndCheckDuplicateWebhookEvent({
          organizationId: target.organizationId,
          source: "meta_whatsapp",
          externalEventId: externalId,
          eventType: `message.${normalizedStatus}`,
          payload: st as unknown as Record<string, unknown>,
        });

        if (dedup.duplicate) continue;
        acceptedEvents += 1;

        if (redisEnabled) {
          await enqueueIdempotentJob(
            QUEUE_NAMES.MESSAGE_STATUS,
            "status-update",
            {
              organizationId: target.organizationId,
              eventId: dedup.eventId,
              externalEventId: externalId,
              statusEvent: { ...st, status: normalizedStatus },
            },
            externalId
          );
        } else {
          await applyMetaStatusWebhookUpdate({
            organizationId: target.organizationId,
            eventId: dedup.eventId,
            statusEvent: { ...st, status: normalizedStatus },
          });
        }
      }

      for (const msg of val.messages ?? []) {
        if (!msg?.id || !msg?.from) continue;
        const externalId = `inbound:${msg.id}`;
        const dedup = await recordAndCheckDuplicateWebhookEvent({
          organizationId: target.organizationId,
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
              organizationId: target.organizationId,
              whatsappAccountId: target.whatsappAccountId,
              eventId: dedup.eventId,
              contactName,
              message: msg,
            },
            externalId
          );
        } else {
          await processInboundWebhookMessage({
            organizationId: target.organizationId,
            whatsappAccountId: target.whatsappAccountId,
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
