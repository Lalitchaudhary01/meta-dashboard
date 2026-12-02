import type { WorkflowNodeItem } from "@/types/modules";

export function validateWorkflowNodesForActivation(
  nodes: readonly WorkflowNodeItem[]
): { valid: boolean; reason?: string } {
  if (nodes.length < 2) {
    return {
      valid: false,
      reason: "Workflow must have at least one Trigger node and one Action node.",
    };
  }

  const triggers = nodes.filter((n) => n.kind === "trigger");
  const actions = nodes.filter((n) => n.kind === "action");
  if (triggers.length === 0) {
    return {
      valid: false,
      reason: "Workflow requires at least one Trigger node.",
    };
  }
  if (actions.length === 0) {
    return {
      valid: false,
      reason: "Workflow requires at least one Action node.",
    };
  }

  for (const node of nodes) {
    if (!node.title.trim() || !node.subtype.trim()) {
      return {
        valid: false,
        reason: `Node "${node.id}" is missing a title or subtype configuration.`,
      };
    }
  }

  return { valid: true };
}

