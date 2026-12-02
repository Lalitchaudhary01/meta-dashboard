"use server";

import { runAuthenticatedAction } from "@/lib/auth";
import {
  getGroupByIdSchema,
  getGroupsQuerySchema,
} from "../schemas/group.schema";
import {
  getGroupByIdForSession,
  getGroupsForSession,
} from "../services/group.server.service";

export async function getGroupsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "groups.view",
    schema: getGroupsQuerySchema,
    input,
    handler: async (ctx, parsed) => {
      return getGroupsForSession(ctx, parsed);
    },
  });
}

export async function getGroupByIdAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "groups.view",
    schema: getGroupByIdSchema,
    input,
    handler: async (ctx, parsed) => {
      return getGroupByIdForSession(ctx, parsed.groupId);
    },
  });
}

