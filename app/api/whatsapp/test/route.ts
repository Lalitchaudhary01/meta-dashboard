import { NextRequest, NextResponse } from "next/server";

import { logStructured } from "@/lib/observability/logger";

const GRAPH_API_BASE_URL = "https://graph.facebook.com";
const GRAPH_API_VERSION_REGEX = /^v\d+\.\d+$/;
const PHONE_NUMBER_ID_REGEX = /^\d+$/;
const RECIPIENT_E164_DIGITS_REGEX = /^[1-9]\d{9,14}$/;
const DEFAULT_TEST_MESSAGE = "Hello! ArthoVista WhatsApp API test successful.";
const REQUEST_TIMEOUT_MS = 15_000;

interface WhatsAppTestRequestBody {
  to?: unknown;
  message?: unknown;
}

function normalizeRecipientNumber(raw: string): string {
  const cleaned = raw.trim().replace(/[\s()-]/g, "");
  return cleaned.startsWith("+") ? cleaned.slice(1) : cleaned;
}

function maskPhone(digits: string): string {
  if (digits.length <= 4) return "****";
  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "Unknown network error";
}

export async function POST(request: NextRequest) {
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() ?? "";
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "";

  const missingEnvVars: string[] = [];
  if (!apiVersion) missingEnvVars.push("WHATSAPP_API_VERSION");
  if (!accessToken) missingEnvVars.push("WHATSAPP_ACCESS_TOKEN");
  if (!phoneNumberId) missingEnvVars.push("WHATSAPP_PHONE_NUMBER_ID");

  if (missingEnvVars.length > 0) {
    logStructured("error", "whatsapp.test.missing_env", {
      missingEnvVars,
    });
    return NextResponse.json(
      {
        error: "Missing required WhatsApp Cloud API environment variables.",
        missing: missingEnvVars,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!GRAPH_API_VERSION_REGEX.test(apiVersion)) {
    return NextResponse.json(
      {
        error:
          "Invalid WHATSAPP_API_VERSION format. Expected format like v21.0.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!PHONE_NUMBER_ID_REGEX.test(phoneNumberId)) {
    return NextResponse.json(
      {
        error:
          "Invalid WHATSAPP_PHONE_NUMBER_ID format. Expected numeric Meta Phone Number ID.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: WhatsAppTestRequestBody;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    body = parsed as WhatsAppTestRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (typeof body.to !== "string" || !body.to.trim()) {
    return NextResponse.json(
      {
        error:
          "Recipient phone number (`to`) is required in international format (e.g. 918445646300).",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const normalizedTo = normalizeRecipientNumber(body.to);
  if (!RECIPIENT_E164_DIGITS_REGEX.test(normalizedTo)) {
    return NextResponse.json(
      {
        error:
          "Invalid recipient phone number. Provide 10-15 digits including country code without non-numeric characters (e.g. 918445646300).",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let messageText = DEFAULT_TEST_MESSAGE;
  if (body.message !== undefined) {
    if (typeof body.message !== "string" || !body.message.trim()) {
      return NextResponse.json(
        { error: "`message` must be a non-empty string when provided." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    messageText = body.message.trim();
  }

  if (messageText.length > 4096) {
    return NextResponse.json(
      { error: "`message` exceeds WhatsApp's 4096-character limit." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const endpoint = `${GRAPH_API_BASE_URL}/${apiVersion}/${phoneNumberId}/messages`;
  const payload = {
    messaging_product: "whatsapp" as const,
    to: normalizedTo,
    type: "text" as const,
    text: {
      body: messageText,
    },
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const metaResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const rawText = await metaResponse.text();
    let metaJson: unknown;
    try {
      metaJson = rawText ? JSON.parse(rawText) : {};
    } catch {
      metaJson = { raw: rawText };
    }

    logStructured(metaResponse.ok ? "info" : "warn", "whatsapp.test.response", {
      status: metaResponse.status,
      apiVersion,
      phoneNumberId,
      to: maskPhone(normalizedTo),
    });

    return NextResponse.json(metaJson, {
      status: metaResponse.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "AbortError";
    const safeMessage = getSafeErrorMessage(error);

    logStructured("error", "whatsapp.test.network_error", {
      apiVersion,
      phoneNumberId,
      to: maskPhone(normalizedTo),
      timeout: isTimeout,
      message: safeMessage,
    });

    return NextResponse.json(
      {
        error: isTimeout
          ? `Meta WhatsApp Cloud API request timed out after ${REQUEST_TIMEOUT_MS}ms.`
          : "Failed to communicate with Meta WhatsApp Cloud API.",
        details: safeMessage,
      },
      {
        status: isTimeout ? 504 : 502,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
