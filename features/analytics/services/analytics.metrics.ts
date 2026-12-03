export function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function calculateRate(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0) return 0;
  return roundOneDecimal((numerator / denominator) * 100);
}

export function calculateChangePercent(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return roundOneDecimal(((current - previous) / previous) * 100);
}

export interface RawMessageStatusCounts {
  queuedCount: number;
  sentOnlyCount: number;
  deliveredOnlyCount: number;
  readCount: number;
  failedCount: number;
  inboundCount: number;
  outboundCount: number;
}

/**
 * Aggregates outbound delivery funnel cleanly without ever treating SENT as DELIVERED.
 * - sentTotal = SENT + DELIVERED + READ (messages accepted/sent by provider)
 * - deliveredTotal = DELIVERED + READ (messages confirmed delivered by Meta webhooks)
 * - readTotal = READ
 * - failedTotal = FAILED
 * - pendingTotal = QUEUED
 */
export function computeMessageMetrics(raw: RawMessageStatusCounts) {
  const sentTotal = raw.sentOnlyCount + raw.deliveredOnlyCount + raw.readCount;
  const deliveredTotal = raw.deliveredOnlyCount + raw.readCount;
  const readTotal = raw.readCount;
  const failedTotal = raw.failedCount;
  const pendingCount = raw.queuedCount;
  const dispatchAttempts = sentTotal + failedTotal;

  return {
    totalMessages: raw.inboundCount + raw.outboundCount,
    incomingCount: raw.inboundCount,
    outgoingCount: raw.outboundCount,
    pendingCount,
    sentOnlyCount: raw.sentOnlyCount,
    totalSent: sentTotal,
    deliveredOnlyCount: raw.deliveredOnlyCount,
    deliveredTotal,
    readTotal,
    failedTotal,
    deliveryRate: calculateRate(deliveredTotal, sentTotal),
    readRate: calculateRate(readTotal, deliveredTotal),
    failureRate: calculateRate(failedTotal, dispatchAttempts),
  };
}

export interface CampaignMetricInput {
  totalTargeted: number;
  queuedCount: number;
  pendingCount: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  failedCount: number;
  skippedCount: number;
}

export function computeCampaignMetricRates(input: CampaignMetricInput) {
  const attempted = input.sentCount + input.failedCount;
  return {
    audienceSize: input.totalTargeted,
    queuedRecipients: input.queuedCount,
    pendingRecipients: input.pendingCount,
    sentCount: input.sentCount,
    deliveredCount: input.deliveredCount,
    readCount: input.readCount,
    failedCount: input.failedCount,
    skippedCount: input.skippedCount,
    deliveryRate: calculateRate(input.deliveredCount, input.sentCount),
    readRate: calculateRate(input.readCount, input.deliveredCount),
    failureRate: calculateRate(input.failedCount, attempted),
  };
}

export interface ConversationLatencyInput {
  conversationId: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  messages: ReadonlyArray<{
    direction: "INBOUND" | "OUTBOUND";
    createdAt: Date;
  }>;
}

/**
 * Calculates genuine first-response latency (first OUTBOUND after first INBOUND per conversation)
 * and closed conversation resolution time. Returns null when real samples are unavailable.
 */
export function computeConversationLatencies(
  conversations: readonly ConversationLatencyInput[]
): {
  avgResponseMinutes: number | null;
  avgResolutionMinutes: number | null;
  measuredResponseSamples: number;
  measuredResolutionSamples: number;
} {
  let responseMinutesSum = 0;
  let responseSamples = 0;
  let resolutionMinutesSum = 0;
  let resolutionSamples = 0;

  for (const conv of conversations) {
    if (conv.status === "CLOSED" || conv.status === "ARCHIVED") {
      const resMs = conv.updatedAt.getTime() - conv.createdAt.getTime();
      if (resMs >= 0) {
        resolutionMinutesSum += resMs / 60_000;
        resolutionSamples += 1;
      }
    }

    const sorted = [...conv.messages].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
    );
    const firstInbound = sorted.find((m) => m.direction === "INBOUND");
    if (!firstInbound) continue;
    const firstReply = sorted.find(
      (m) =>
        m.direction === "OUTBOUND" &&
        m.createdAt.getTime() > firstInbound.createdAt.getTime()
    );
    if (!firstReply) continue;

    const latencyMs =
      firstReply.createdAt.getTime() - firstInbound.createdAt.getTime();
    responseMinutesSum += latencyMs / 60_000;
    responseSamples += 1;
  }

  return {
    avgResponseMinutes:
      responseSamples > 0
        ? roundOneDecimal(responseMinutesSum / responseSamples)
        : null,
    avgResolutionMinutes:
      resolutionSamples > 0
        ? roundOneDecimal(resolutionMinutesSum / resolutionSamples)
        : null,
    measuredResponseSamples: responseSamples,
    measuredResolutionSamples: resolutionSamples,
  };
}

export function computeAutomationRates(counts: {
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  skippedExecutions: number;
}) {
  const finished =
    counts.successfulExecutions +
    counts.failedExecutions +
    counts.skippedExecutions;
  const denom = finished > 0 ? finished : counts.totalExecutions;
  return {
    successRate: calculateRate(counts.successfulExecutions, denom),
    failureRate: calculateRate(counts.failedExecutions, denom),
  };
}
