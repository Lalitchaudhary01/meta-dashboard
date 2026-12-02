"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { createRoleSchema } from "../schemas/role.schema";
import {
  createCustomRole,
  updateRolePermissionsForOrg,
} from "../services/role.server.service";

const createRoleWithPermsSchema = createRoleSchema.extend({
  permissions: z.array(z.string()).default([]),
});

const updateRolePermsSchema = z.object({
  roleId: z.string().uuid(),
  permissions: z.array(z.string()),
});

export async function createRoleAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "team.roles.manage",
    schema: createRoleWithPermsSchema,
    input,
    handler: async (ctx, parsed) => {
      return createCustomRole(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/roles");
  }
  return res;
}

export async function updateRolePermissionsAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "team.roles.manage",
    schema: updateRolePermsSchema,
    input,
    handler: async (ctx, parsed) => {
      return updateRolePermissionsForOrg(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/roles");
  }
  return res;
}
