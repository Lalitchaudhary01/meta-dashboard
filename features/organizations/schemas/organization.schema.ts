import { z } from "zod";
import { passwordPolicySchema } from "@/features/auth/schemas/auth.schema";

export const createOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(80, "Organization name is too long"),
  legalName: z.string().trim().min(2).max(100).optional().or(z.literal("")),
  email: z.string().trim().email("Enter a valid organization email").optional().or(z.literal("")),
  phone: z.string().trim().max(24).optional().or(z.literal("")),
  website: z
    .string()
    .trim()
    .url("Enter a valid URL (including https://)")
    .optional()
    .or(z.literal("")),
});

export const switchOrganizationSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),
});

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  legalName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email(),
  phone: z.string().trim().max(24).optional(),
  website: z.string().trim().url().optional().or(z.literal("")),
});

export const inviteOrganizationMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80)
    .optional(),
  email: z.string().trim().email("Enter a valid work email address"),
  roleId: z.string().uuid("Select a valid role"),
  department: z
    .enum(["Support", "Sales", "Marketing", "Operations", "Engineering"])
    .default("Support"),
  invitationMessage: z.string().trim().max(300).optional().default(""),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token"),
  name: z.string().trim().min(2, "Full name is required").max(80).optional(),
  password: passwordPolicySchema.optional(),
  existingAccountPassword: z.string().min(1).optional(),
});

export const rejectInvitationSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token"),
});

export const removeOrganizationMemberSchema = z.object({
  memberId: z.string().min(1),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type SwitchOrganizationInput = z.infer<typeof switchOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type InviteOrganizationMemberInput = z.infer<
  typeof inviteOrganizationMemberSchema
>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type RejectInvitationInput = z.infer<typeof rejectInvitationSchema>;

