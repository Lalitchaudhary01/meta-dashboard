import { z } from "zod";

export const inviteMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Name is too long"),
  email: z.string().trim().email("Enter a valid work email address"),
  roleId: z.string().min(1, "Select a role"),
  department: z.enum([
    "Support",
    "Sales",
    "Marketing",
    "Operations",
    "Engineering",
  ]),
  invitationMessage: z.string().trim().max(300),
});

export type InviteMemberValues = z.infer<typeof inviteMemberSchema>;

