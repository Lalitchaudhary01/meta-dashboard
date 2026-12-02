"use client";

import {
  ArrowDown,
  ArrowUp,
  Clock,
  GitBranch,
  Play,
  Trash2,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkflowNodeItem, WorkflowNodeKind } from "@/types/modules";

const KIND_STYLES: Record<
  WorkflowNodeKind,
  { badge: string; label: string }
> = {
  trigger: {
    badge: "bg-primary-light text-primary-light-foreground",
    label: "TRIGGER",
  },
  condition: {
    badge: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    label: "CONDITION",
  },
  action: {
    badge: "bg-secondary text-foreground",
    label: "ACTION",
  },
  delay: {
    badge: "bg-warning-soft text-amber-800 dark:text-amber-300",
    label: "DELAY",
  },
};

interface WorkflowNodeProps {
  node: WorkflowNodeItem;
  selected: boolean;
  index: number;
  total: number;
  onSelect: () => void;
  onDelete?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

export function WorkflowNode({
  node,
  selected,
  index,
  total,
  onSelect,
  onDelete,
  onMoveUp,
  onMoveDown,
}: WorkflowNodeProps) {
  const style = KIND_STYLES[node.kind];

  return (
    <div className="flex flex-col items-center">
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        className={cn(
          "w-full max-w-sm rounded-[10px] border bg-card p-3.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          selected
            ? "border-primary ring-2 ring-primary/15"
            : "border-border hover:border-foreground/20"
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide",
              style.badge
            )}
          >
            {node.kind === "trigger" ? (
              <Zap className="h-2.5 w-2.5" />
            ) : node.kind === "condition" ? (
              <GitBranch className="h-2.5 w-2.5" />
            ) : node.kind === "delay" ? (
              <Clock className="h-2.5 w-2.5" />
            ) : (
              <Play className="h-2.5 w-2.5" />
            )}
            <span>{style.label}</span>
          </span>

          <div
            className="flex items-center gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            {node.kind !== "trigger" && onMoveUp && index > 1 ? (
              <button
                type="button"
                onClick={onMoveUp}
                aria-label="Move node up"
                className="rounded p-1 text-tertiary hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
            ) : null}
            {node.kind !== "trigger" && onMoveDown && index < total - 1 ? (
              <button
                type="button"
                onClick={onMoveDown}
                aria-label="Move node down"
                className="rounded p-1 text-tertiary hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            ) : null}
            {node.kind !== "trigger" && onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                aria-label="Delete node"
                className="rounded p-1 text-tertiary hover:bg-accent hover:text-danger cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            ) : null}
          </div>
        </div>

        <p className="mt-2 text-[13px] font-semibold text-foreground">
          {node.title}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {node.configSummary}
        </p>
      </div>

      {index < total - 1 ? (
        <div
          aria-hidden="true"
          className="flex flex-col items-center py-0.5 text-tertiary"
        >
          <div className="h-4 w-px bg-border" />
          <ArrowDown className="h-3 w-3 -mt-0.5" />
        </div>
      ) : null}
    </div>
  );
}

