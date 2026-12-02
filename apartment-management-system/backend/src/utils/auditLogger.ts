/**
 * Audit Logger Utility
 * Records auditable administrative and operational actions in PostgreSQL.
 */

import prisma from '../config/prisma';

export interface AuditLogParams {
  userId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  metadata?: Record<string, any> | null;
  ipAddress?: string | null;
}

export async function recordAuditLog(params: AuditLogParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId || null,
        action: params.action,
        resource: params.resource,
        resourceId: params.resourceId || null,
        metadata: params.metadata || undefined,
        ipAddress: params.ipAddress || null,
      },
    });
  } catch (error) {
    // Non-blocking log failure warning to ensure primary transaction is not disrupted
    console.error('⚠️ Failed to write audit log entry:', error);
  }
}
