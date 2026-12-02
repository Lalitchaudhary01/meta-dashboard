import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Phone,
  Reply,
  Video,
} from "lucide-react";
import { renderManagedTemplateBody } from "@/services/templates.service";
import type { TemplateButton, TemplateHeaderType } from "@/types/modules";

interface TemplatePreviewProps {
  headerType: TemplateHeaderType;
  headerText?: string;
  body: string;
  footer?: string;
  sampleValues?: Record<string, string>;
  buttons?: readonly TemplateButton[];
}

export function TemplatePreview({
  headerType,
  headerText,
  body,
  footer,
  sampleValues = {},
  buttons = [],
}: TemplatePreviewProps) {
  const renderedBody = renderManagedTemplateBody(
    body || "Enter your WhatsApp message body to preview here...",
    sampleValues
  );

  return (
    <div className="rounded-[10px] border border-border bg-background p-4">
      <div className="mx-auto max-w-sm space-y-1.5">
        <div className="rounded-lg border border-emerald-200/70 bg-primary-light/60 p-3.5 text-xs space-y-2 dark:border-emerald-900/50">
          {headerType === "text" && headerText ? (
            <p className="text-[13px] font-semibold text-foreground">
              {headerText}
            </p>
          ) : null}

          {headerType === "image" ||
          headerType === "video" ||
          headerType === "document" ? (
            <div className="flex h-24 items-center justify-center rounded-md border border-border bg-card text-tertiary">
              <div className="flex flex-col items-center gap-1 text-[11px]">
                {headerType === "image" ? (
                  <ImageIcon className="h-5 w-5" />
                ) : headerType === "video" ? (
                  <Video className="h-5 w-5" />
                ) : (
                  <FileText className="h-5 w-5" />
                )}
                <span className="capitalize">
                  {headerType} header {headerText ? `· ${headerText}` : ""}
                </span>
              </div>
            </div>
          ) : null}

          <p className="whitespace-pre-wrap leading-relaxed text-foreground">
            {renderedBody}
          </p>

          {footer ? (
            <p className="text-[10.5px] text-muted-foreground">{footer}</p>
          ) : null}
        </div>

        {buttons.length > 0 ? (
          <div className="space-y-1">
            {buttons.map((btn) => (
              <div
                key={btn.id}
                className="flex items-center justify-center gap-1.5 rounded-md border border-border bg-card py-2 text-xs font-medium text-primary"
              >
                {btn.type === "url" ? (
                  <ExternalLink className="h-3 w-3" />
                ) : btn.type === "phone" ? (
                  <Phone className="h-3 w-3" />
                ) : (
                  <Reply className="h-3 w-3" />
                )}
                <span>{btn.label || "Button"}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

