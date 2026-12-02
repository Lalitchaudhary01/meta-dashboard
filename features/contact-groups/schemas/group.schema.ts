import { z } from "zod";

export const segmentConditionSchema = z.object({
  id: z.string(),
  field: z.enum([
    "name",
    "city",
    "country",
    "company",
    "tags",
    "createdAt",
    "lastInteractionAt",
    "optInStatus",
  ]),
  operator: z.enum(["contains", "equals", "not_equals", "before", "after"]),
  value: z.string().trim().min(1, "Enter a filter value"),
});

export const groupFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Group name must be at least 2 characters")
    .max(60, "Group name is too long"),
  description: z
    .string()
    .trim()
    .min(4, "Add a brief group description")
    .max(240, "Description is too long"),
  color: z.string().min(1),
  type: z.enum(["static", "dynamic"]),
  memberIds: z.array(z.string()),
  tagsText: z.string().trim(),
});

export type GroupFormValues = z.infer<typeof groupFormSchema>;

