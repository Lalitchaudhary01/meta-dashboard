import { z } from "zod";

export const campaignDetailsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Campaign name must be at least 3 characters")
    .max(80, "Campaign name is too long"),
  description: z
    .string()
    .trim()
    .min(6, "Provide a brief campaign description")
    .max(240, "Description is too long"),
  category: z.enum(["Promotional", "Utility", "Onboarding", "Retention"]),
  internalNotes: z.string().trim().max(400),
});

export const campaignScheduleSchema = z
  .object({
    mode: z.enum(["now", "later"]),
    date: z.string(),
    time: z.string(),
    timezone: z.string().min(1),
    confirmedPolicy: z.boolean().refine((val) => val === true, {
      message: "Confirm WhatsApp opt-in and template policy compliance",
    }),
  })
  .refine(
    (data) =>
      data.mode === "now" ||
      (data.date.trim().length > 0 && data.time.trim().length > 0),
    {
      message: "Select both date and time for scheduled delivery",
      path: ["date"],
    }
  );

export type CampaignDetailsValues = z.infer<typeof campaignDetailsSchema>;
export type CampaignScheduleValues = z.infer<typeof campaignScheduleSchema>;

