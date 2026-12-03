import { z } from "zod";

export const workflowSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Workflow name must be at least 3 characters")
    .max(70, "Workflow name is too long"),
  description: z
    .string()
    .trim()
    .min(5, "Provide a brief workflow description")
    .max(200, "Description is too long"),
});

export const workflowNodeSchema = z.object({
  id: z.string().trim().min(1).max(64),
  kind: z.enum(["trigger", "condition", "action", "delay"]),
  title: z.string().trim().min(1).max(80),
  subtype: z.string().trim().min(1).max(80),
  configSummary: z.string().trim().max(240).default(""),
  params: z.record(z.string(), z.string()).default({}),
});

export const createWorkflowInputSchema = z.object({
  name: workflowSchema.shape.name,
  description: z.string().trim().max(240).optional().default(""),
  triggerType: z.string().trim().min(2).max(80),
  nodes: z.array(workflowNodeSchema).max(25).optional().default([]),
});

export const updateWorkflowInputSchema = z.object({
  workflowId: z.string().uuid("Invalid workflow ID"),
  name: workflowSchema.shape.name.optional(),
  description: z.string().trim().max(240).optional(),
  triggerType: z.string().trim().min(2).max(80).optional(),
  nodes: z.array(workflowNodeSchema).max(25).optional(),
});

export const workflowIdSchema = z.object({
  workflowId: z.string().uuid("Invalid workflow ID"),
});

export const testWorkflowInputSchema = z.object({
  workflowId: z.string().uuid("Invalid workflow ID"),
  contactId: z.string().uuid().optional(),
  messageContent: z.string().trim().max(500).optional(),
  persistDryRunLog: z.boolean().optional().default(true),
});

export const getWorkflowsQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z
    .enum(["ALL", "ACTIVE", "PAUSED", "DRAFT", "ERROR"])
    .optional()
    .default("ALL"),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(50).optional().default(10),
});

export const getWorkflowExecutionsQuerySchema = z.object({
  workflowId: z.string().uuid().optional(),
  status: z
    .enum([
      "ALL",
      "RUNNING",
      "WAITING",
      "PAUSED",
      "CANCELLED",
      "SUCCESS",
      "FAILED",
      "SKIPPED",
    ])
    .optional()
    .default("ALL"),
  page: z.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.number().int().min(1).max(50).optional().default(20),
});

export const executionIdSchema = z.object({
  executionId: z.string().uuid("Invalid execution ID"),
});

export type WorkflowFormValues = z.infer<typeof workflowSchema>;
export type CreateWorkflowInput = z.infer<typeof createWorkflowInputSchema>;
export type UpdateWorkflowInput = z.infer<typeof updateWorkflowInputSchema>;
export type GetWorkflowsQueryInput = z.infer<typeof getWorkflowsQuerySchema>;
export type GetWorkflowExecutionsQueryInput = z.infer<
  typeof getWorkflowExecutionsQuerySchema
>;
