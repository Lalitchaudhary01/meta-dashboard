import { z } from "zod";

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(6, "Enter your current demo password (min 6 chars)"),
    newPassword: z
      .string()
      .min(10, "New password must be at least 10 characters")
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[a-z]/, "Include at least one lowercase letter")
      .regex(/\d/, "Include at least one number"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((vals) => vals.newPassword === vals.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const updateEmailSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

export const twoFactorCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit demo verification code (e.g. 482910)"),
});

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export type UpdateEmailFormValues = z.infer<typeof updateEmailSchema>;
export type TwoFactorCodeFormValues = z.infer<typeof twoFactorCodeSchema>;

