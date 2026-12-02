"use server";

import { z } from "zod";

import { runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const emptySchema = z.object({}).optional();

export async function listPermissionsAction(input: unknown = {}) {
  return runAuthenticatedAction({
    permission: "team.roles.manage",
    schema: emptySchema,
    input,
    handler: async () => {
      return prisma.permission.findMany({
        orderBy: [{ module: "asc" }, { key: "asc" }],
      });
    },
  });
}

