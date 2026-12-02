import type {
  ManagedTemplate,
  TemplateButton,
  TemplateHeaderType,
} from "@/types/modules";

export function extractTemplateVariables(body: string): string[] {
  const matches = body.match(/\{\{(\d+)\}\}/g) ?? [];
  const unique = Array.from(
    new Set(matches.map((token) => token.replace(/[{}]/g, "")))
  );
  return unique.sort((a, b) => Number(a) - Number(b));
}

export function renderManagedTemplateBody(
  body: string,
  sampleValues: Record<string, string>
): string {
  return body.replace(/\{\{(\d+)\}\}/g, (full, key: string) => {
    const val = sampleValues[key]?.trim();
    return val ? val : full;
  });
}

export function getHeaderTypeLabel(headerType: TemplateHeaderType): string {
  switch (headerType) {
    case "none":
      return "None";
    case "text":
      return "Text";
    case "image":
      return "Image";
    case "video":
      return "Video";
    case "document":
      return "Document";
  }
}

export function getTemplateEstimatedCost(
  category: ManagedTemplate["category"]
): number {
  if (category === "Marketing") return 0.045;
  if (category === "Authentication") return 0.008;
  return 0.012;
}

export function validateTemplateButtons(buttons: readonly TemplateButton[]): string | null {
  for (const btn of buttons) {
    if (!btn.label.trim()) {
      return "All buttons must have a label.";
    }
    if (btn.type === "url" && !(btn.value ?? "").startsWith("http")) {
      return `Website URL for "${btn.label}" must start with http:// or https://`;
    }
    if (btn.type === "phone" && (btn.value ?? "").trim().length < 7) {
      return `Phone number for "${btn.label}" is incomplete.`;
    }
  }
  return null;
}

