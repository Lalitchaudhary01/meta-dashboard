import { z } from "zod";

export const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(40, "Role name is too long")
    .refine(
      (val) => val.toLowerCase() !== "super admin",
      "Super Admin role is not permitted in workspace RBAC"
    ),
  description: z
    .string()
    .trim()
    .min(6, "Provide a brief role description")
    .max(200),
});

export type CreateRoleValues = z.infer<typeof createRoleSchema>;

