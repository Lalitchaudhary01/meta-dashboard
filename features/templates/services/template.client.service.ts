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

export function validateSequentialVariables(body: string): string | null {
  if (/\{\{0+\}\}/.test(body)) {
    return "Template variables must start at {{1}} ({{0}} is invalid).";
  }
  const vars = extractTemplateVariables(body).map(Number);
  for (let i = 0; i < vars.length; i += 1) {
    if (vars[i] !== i + 1) {
      return `Variables must be sequential starting at {{1}} (missing {{${i + 1}}}).`;
    }
  }
  return null;
}

export { renderManagedTemplateBody } from "@/lib/utils";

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

export function validateTemplateButtons(
  buttons: readonly TemplateButton[]
): string | null {
  if (buttons.length > 3) {
    return "WhatsApp templates support at most 3 buttons.";
  }
  const urlCount = buttons.filter((b) => b.type === "url").length;
  const phoneCount = buttons.filter((b) => b.type === "phone").length;
  if (urlCount > 2) {
    return "At most 2 URL buttons are allowed per template.";
  }
  if (phoneCount > 1) {
    return "At most 1 phone number button is allowed per template.";
  }

  for (const btn of buttons) {
    if (!btn.label.trim()) {
      return "All buttons must have a label.";
    }
    if (btn.label.trim().length > 25) {
      return `Button label "${btn.label}" cannot exceed 25 characters.`;
    }
    if (btn.type === "url" && !(btn.value ?? "").startsWith("http")) {
      return `Website URL for "${btn.label}" must start with http:// or https://`;
    }
    if (btn.type === "phone") {
      const digits = (btn.value ?? "").replace(/[^\d]/g, "");
      if (digits.length < 7 || digits.length > 15) {
        return `Phone number for "${btn.label}" must include 7–15 digits.`;
      }
    }
  }
  return null;
}
