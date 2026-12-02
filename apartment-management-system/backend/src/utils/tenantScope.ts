import { Role } from '@prisma/client';
import prisma from '../config/prisma';
import { AuthUserPayload } from '../@types/express';

export class TenantAccessError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number = 403) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, TenantAccessError.prototype);
  }
}

/**
 * Verify that an authenticated user (Admin or non-Admin) is authorized
 * to access or mutate resources belonging to `buildingId`.
 */
export async function assertBuildingAccess(
  user: AuthUserPayload,
  buildingId: string
): Promise<{ id: string; ownerId: string | null }> {
  if (!buildingId) {
    throw new TenantAccessError('Building ID is required', 400);
  }

  const building = await prisma.building.findUnique({
    where: { id: buildingId },
    select: { id: true, ownerId: true },
  });

  if (!building) {
    throw new TenantAccessError('Building not found', 404);
  }

  if (user.role === Role.ADMIN) {
    const isOwner =
      building.ownerId === user.userId ||
      (building.ownerId === null && user.buildingId === buildingId);

    if (!isOwner) {
      throw new TenantAccessError(
        'Access denied: Cross-apartment access is strictly prohibited',
        403
      );
    }
    return building;
  }

  if (user.buildingId !== buildingId) {
    throw new TenantAccessError(
      'Access denied: Cross-building data access is strictly prohibited',
      403
    );
  }

  return building;
}

/**
 * Convenience overload when a service method only receives `adminId` and `buildingId`.
 */
export async function assertAdminOwnsBuilding(
  adminId: string,
  buildingId: string
): Promise<{ id: string; ownerId: string | null }> {
  const admin = await prisma.user.findUnique({
    where: { id: adminId },
    select: { id: true, email: true, role: true, buildingId: true, isActive: true },
  });

  if (!admin || !admin.isActive || admin.role !== Role.ADMIN) {
    throw new TenantAccessError('Access denied: Administrator privileges required', 403);
  }

  return assertBuildingAccess(
    {
      userId: admin.id,
      email: admin.email,
      role: admin.role,
      buildingId: admin.buildingId,
    },
    buildingId
  );
}

/**
 * Return all building IDs owned by the authenticated admin.
 * Never returns an unbounded/unfiltered list across other admins' apartments.
 */
export async function getAdminBuildingIds(user: AuthUserPayload): Promise<string[]> {
  if (user.role !== Role.ADMIN) {
    return user.buildingId ? [user.buildingId] : [];
  }

  const buildings = await prisma.building.findMany({
    where: {
      OR: [
        { ownerId: user.userId },
        ...(user.buildingId ? [{ id: user.buildingId, ownerId: null }] : []),
      ],
    },
    select: { id: true },
    orderBy: { code: 'asc' },
  });

  return buildings.map((b) => b.id);
}

/**
 * Resolve and validate the target building ID for an admin operation.
 * Rejects any user-supplied buildingId that does not belong to the authenticated admin.
 */
export async function resolveAdminBuildingId(
  user: AuthUserPayload,
  requestedBuildingId?: string | null
): Promise<string> {
  if (requestedBuildingId && requestedBuildingId !== 'ALL') {
    await assertBuildingAccess(user, requestedBuildingId);
    return requestedBuildingId;
  }

  if (user.buildingId) {
    await assertBuildingAccess(user, user.buildingId);
    return user.buildingId;
  }

  const owned = await prisma.building.findFirst({
    where: { ownerId: user.userId },
    select: { id: true },
    orderBy: { code: 'asc' },
  });

  if (!owned) {
    throw new TenantAccessError(
      'Access denied: No apartment workspace is associated with this administrator account',
      403
    );
  }

  return owned.id;
}

/**
 * Get active admin user IDs responsible for a specific building (for scoped notifications).
 */
export async function getBuildingAdminIds(
  buildingId: string,
  tx?: any
): Promise<string[]> {
  const client = tx || prisma;
  const admins = await client.user.findMany({
    where: {
      role: Role.ADMIN,
      isActive: true,
      OR: [
        { buildingId },
        { ownedBuildings: { some: { id: buildingId } } },
      ],
    },
    select: { id: true },
  });

  return admins.map((a: { id: string }) => a.id);
}
