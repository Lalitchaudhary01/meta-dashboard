import { NextResponse } from "next/server";

import { CONNECTFLOW_API_SCOPES, CONNECTFLOW_WEBHOOK_EVENT_CATALOG } from "@/features/api-webhooks/constants/webhook-events";

export function buildConnectFlowOpenApiSpec(baseUrl?: string) {
  const serverUrl = (
    baseUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  return {
    openapi: "3.1.0",
    info: {
      title: "ConnectFlow Public REST API",
      version: "1.0.0",
      description:
        "Organization-scoped WhatsApp Business CRM REST API v1 authenticated with scoped API keys (`cf_live_...`).",
    },
    servers: [{ url: `${serverUrl}/api/v1`, description: "ConnectFlow REST API v1" }],
    components: {
      securitySchemes: {
        BearerApiKey: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "cf_live_<token>",
          description: "Pass an active scoped ConnectFlow API key as `Authorization: Bearer cf_live_...`",
        },
      },
    },
    security: [{ BearerApiKey: [] }],
    paths: {
      "/contacts": {
        get: {
          summary: "List contacts",
          "x-required-scope": "contacts.read",
          parameters: [
            { name: "page", in: "query", schema: { type: "integer", default: 1 } },
            { name: "pageSize", in: "query", schema: { type: "integer", default: 20, maximum: 100 } },
            { name: "search", in: "query", schema: { type: "string" } },
            { name: "optInStatus", in: "query", schema: { type: "string", enum: ["all", "opted_in", "pending", "opted_out"] } },
          ],
          responses: { "200": { description: "Paginated contacts list" } },
        },
        post: {
          summary: "Create contact",
          "x-required-scope": "contacts.write",
          responses: { "201": { description: "Contact created" } },
        },
      },
      "/contacts/{id}": {
        get: { summary: "Get contact by ID", "x-required-scope": "contacts.read", responses: { "200": { description: "Contact record" } } },
        patch: { summary: "Update contact", "x-required-scope": "contacts.write", responses: { "200": { description: "Contact updated" } } },
        delete: { summary: "Delete contact", "x-required-scope": "contacts.write", responses: { "200": { description: "Contact deleted" } } },
      },
      "/groups": {
        get: { summary: "List contact groups", "x-required-scope": "contacts.read", responses: { "200": { description: "Paginated contact groups" } } },
      },
      "/groups/{id}": {
        get: { summary: "Get contact group", "x-required-scope": "contacts.read", responses: { "200": { description: "Contact group record" } } },
      },
      "/templates": {
        get: { summary: "List Meta-approved WhatsApp templates", "x-required-scope": "templates.read", responses: { "200": { description: "Approved templates list" } } },
      },
      "/templates/{id}": {
        get: { summary: "Get approved WhatsApp template", "x-required-scope": "templates.read", responses: { "200": { description: "Approved template" } } },
      },
      "/conversations": {
        get: { summary: "List WhatsApp inbox conversations", "x-required-scope": "conversations.read", responses: { "200": { description: "Conversations list" } } },
      },
      "/conversations/{id}": {
        get: { summary: "Get conversation details", "x-required-scope": "conversations.read", responses: { "200": { description: "Conversation thread details" } } },
      },
      "/messages": {
        post: {
          summary: "Send WhatsApp text, template, or media message",
          "x-required-scope": "messages.send",
          responses: { "202": { description: "Message queued or dispatched to Meta Cloud API" } },
        },
      },
      "/campaigns": {
        get: { summary: "List campaigns", "x-required-scope": "campaigns.read", responses: { "200": { description: "Paginated campaigns" } } },
      },
      "/campaigns/{id}": {
        get: { summary: "Get campaign details", "x-required-scope": "campaigns.read", responses: { "200": { description: "Campaign details and delivery summary" } } },
      },
    },
    "x-api-scopes": CONNECTFLOW_API_SCOPES,
    "x-webhook-events": CONNECTFLOW_WEBHOOK_EVENT_CATALOG,
  };
}

export async function GET() {
  return NextResponse.json(buildConnectFlowOpenApiSpec(), {
    status: 200,
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
