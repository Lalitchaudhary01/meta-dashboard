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

export type WorkflowFormValues = z.infer<typeof workflowSchema>;

