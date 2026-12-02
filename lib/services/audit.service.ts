import { AuditActionType, AuditStatus, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

export interface AppendAuditParams {
  organizationId: string;
  userId?: string | null;
  module: string;
  category?: string;
  action: AuditActionType;
  entityType: string;
  entityId?: string;
  affectedResource?: string;
  description: string;
  status?: AuditStatus;
  changes?: Prisma.InputJsonValue;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string;
  userAgent?: string;
  isSecurityEvent?: boolean;
}

/**
 * Append-only audit log writer. Records are intentionally immutable once persisted.
 */
export async function appendAuditLog(params: AppendAuditParams): Promise<void> {
  await prisma.activityLog.create({
    data: {
      organizationId: params.organizationId,
      userId: params.userId ?? null,
      module: params.module,
      category: params.category ?? params.module,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      affectedResource: params.affectedResource,
      description: params.description,
      status: params.status ?? "SUCCESS",
      changes: params.changes,
      metadata: params.metadata ?? {},
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      isSecurityEvent: Boolean(params.isSecurityEvent),
    },
  });
}

export async function appendSecurityEvent(params: {
  organizationId: string;
  userId?: string | null;
  category: string;
  title: string;
  details: string;
  severity?: "INFO" | "WARNING" | "CRITICAL";
  ipAddress?: string;
}): Promise<void> {
  await prisma.securityEvent.create({
    data: {
      organizationId: params.organizationId,
      userId: params.userId ?? null,
      category: params.category,
      title: params.title,
      details: params.details,
      severity: params.severity ?? "INFO",
      ipAddress: params.ipAddress,
    },
  });
}

