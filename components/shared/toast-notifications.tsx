"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ToastMessage } from "@/types/crm";

interface ToastViewportProps {
  toasts: readonly ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((item) => {
        const tone = item.tone ?? "info";
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              "flex items-start gap-2.5 rounded-[10px] border bg-popover p-3.5 text-popover-foreground shadow-lg",
              tone === "danger" && "border-red-300/70 dark:border-red-900/60"
            )}
          >
            {tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            ) : tone === "danger" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            ) : tone === "warning" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-semibold text-foreground">
                {item.title}
              </p>
              {item.description ? (
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-tertiary transition-colors hover:bg-accent hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

