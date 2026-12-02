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

export const segmentDefinitionSchema = z.object({
  combinator: z.enum(["AND", "OR"]),
  conditions: z.array(segmentConditionSchema),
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

export const createGroupInputSchema = z.object({
  name: z.string().trim().min(2, "Group name must be at least 2 characters").max(60),
  description: z.string().trim().min(4, "Add a brief group description").max(240),
  color: z.string().min(1).default("#16A36A"),
  type: z.enum(["static", "dynamic"]),
  memberIds: z.array(z.string().uuid()).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
  tagsText: z.string().trim().optional().default(""),
  segment: segmentDefinitionSchema.optional(),
});

export const updateGroupInputSchema = z.object({
  id: z.string().uuid("Invalid group ID"),
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().min(4).max(240).optional(),
  color: z.string().min(1).optional(),
  type: z.enum(["static", "dynamic"]).optional(),
  memberIds: z.array(z.string().uuid()).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
  tagsText: z.string().trim().optional(),
  segment: segmentDefinitionSchema.optional(),
});

export const deleteGroupSchema = z.object({
  groupId: z.string().uuid("Invalid group ID"),
});

export const getGroupsQuerySchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
  search: z.string().trim().max(120).optional().default(""),
  type: z.enum(["all", "static", "dynamic"]).default("all"),
});

export const getGroupByIdSchema = z.object({
  groupId: z.string().uuid("Invalid group ID"),
});

export const addContactsToGroupSchema = z.object({
  groupId: z.string().uuid("Invalid group ID"),
  contactIds: z.array(z.string().uuid("Invalid contact ID")).min(1).max(500),
});

export const removeContactsFromGroupSchema = z.object({
  groupId: z.string().uuid("Invalid group ID"),
  contactIds: z.array(z.string().uuid("Invalid contact ID")).min(1).max(500),
});

export type GroupFormValues = z.infer<typeof groupFormSchema>;
export type CreateGroupActionInput = z.infer<typeof createGroupInputSchema>;
export type UpdateGroupActionInput = z.infer<typeof updateGroupInputSchema>;
export type GetGroupsQueryInput = z.infer<typeof getGroupsQuerySchema>;
