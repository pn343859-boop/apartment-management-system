/**
 * Buildings Service (Phase 6 Implementation)
 * Multi-building management with strict tenant isolation and analytics aggregation.
 */

import { Role } from '@prisma/client';
import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { AuthUserPayload } from '../../@types/express';
import { CreateBuildingInput, UpdateBuildingInput } from './buildings.validation';
import {
  assertBuildingAccess,
  assertAdminOwnsBuilding,
  getAdminBuildingIds,
} from '../../utils/tenantScope';

export class BuildingsService {
  /**
   * List buildings accessible to the user
   * Admins get ONLY buildings they own; Residents, Staff, and Security get only their assigned building.
   */
  async listBuildings(user: AuthUserPayload) {
    if (user.role === Role.ADMIN) {
      const buildings = await prisma.building.findMany({
        where: {
          OR: [
            { ownerId: user.userId },
            ...(user.buildingId ? [{ id: user.buildingId, ownerId: null }] : []),
          ],
        },
        include: {
          _count: {
            select: {
              flats: true,
              users: true,
              issues: { where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } },
              charges: { where: { status: { in: ['PENDING', 'OVERDUE'] } } },
            },
          },
        },
        orderBy: { code: 'asc' },
      });

      return buildings.map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        location: b.location,
        address: b.address,
        city: b.city,
        state: b.state,
        pincode: b.pincode,
        totalFloors: b.totalFloors,
        totalFlats: b._count.flats,
        totalMembers: b._count.users,
        openIssues: b._count.issues,
        pendingCharges: b._count.charges,
        createdAt: b.createdAt,
      }));
    }

    if (!user.buildingId) {
      return [];
    }

    const building = await prisma.building.findUnique({
      where: { id: user.buildingId },
      include: {
        _count: {
          select: {
            flats: true,
            users: true,
          },
        },
      },
    });

    if (!building) return [];

    return [
      {
        id: building.id,
        name: building.name,
        code: building.code,
        address: building.address,
        city: building.city,
        state: building.state,
        pincode: building.pincode,
        totalFloors: building.totalFloors,
        totalFlats: building._count.flats,
        totalMembers: building._count.users,
        createdAt: building.createdAt,
      },
    ];
  }

  /**
   * Get building operational details by ID
   * Strict building-level isolation enforced for all roles including Admin.
   */
  async getBuildingById(buildingId: string, user: AuthUserPayload) {
    await assertBuildingAccess(user, buildingId);

    const building = await prisma.building.findUnique({
      where: { id: buildingId },
      include: {
        _count: {
          select: {
            flats: true,
            users: true,
            issues: { where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } },
            visitors: { where: { status: 'CHECKED_IN' } },
            deliveries: { where: { status: 'RECEIVED_AT_GATE' } },
          },
        },
        flats: {
          select: {
            id: true,
            flatNumber: true,
            floor: true,
            bhkType: true,
            _count: { select: { residents: true } },
          },
        },
      },
    });

    if (!building) {
      throw new Error('Building not found');
    }

    const occupiedFlatsCount = building.flats.filter((f) => f._count.residents > 0).length;

    return {
      id: building.id,
      name: building.name,
      code: building.code,
      location: building.location,
      address: building.address,
      city: building.city,
      state: building.state,
      pincode: building.pincode,
      totalFloors: building.totalFloors,
      totalFlats: building._count.flats,
      occupiedFlats: occupiedFlatsCount,
      vacantFlats: building._count.flats - occupiedFlatsCount,
      totalMembers: building._count.users,
      activeComplaints: building._count.issues,
      currentVisitors: building._count.visitors,
      pendingDeliveries: building._count.deliveries,
      createdAt: building.createdAt,
    };
  }

  /**
   * Get detailed Dashboard aggregations for Admin
   */
  async getBuildingDashboard(buildingId: string, user: AuthUserPayload) {
    let buildingFilter: { buildingId: string | { in: string[] } };

    if (buildingId === 'ALL' && user.role === Role.ADMIN) {
      const ownedIds = await getAdminBuildingIds(user);
      buildingFilter = { buildingId: { in: ownedIds } };
    } else {
      await assertBuildingAccess(user, buildingId);
      buildingFilter = { buildingId };
    }

    // 1. Flats & Occupancy
    const flats = await prisma.flat.findMany({
      where: buildingFilter,
      include: {
        _count: { select: { residents: true } },
      },
    });
    const totalFlats = flats.length;
    const occupiedFlats = flats.filter((f) => f._count.residents > 0).length;
    const vacantFlats = totalFlats - occupiedFlats;
    const occupancyRate = totalFlats > 0 ? Math.round((occupiedFlats / totalFlats) * 100) : 0;

    // 2. Financials (Charges & Dues)
    const charges = await prisma.charge.findMany({
      where: buildingFilter,
      select: { amount: true, status: true },
    });
    const totalBilled = charges.reduce((acc, c) => acc + Number(c.amount), 0);
    const totalPaid = charges
      .filter((c) => c.status === 'PAID')
      .reduce((acc, c) => acc + Number(c.amount), 0);
    const totalPending = charges
      .filter((c) => c.status === 'PENDING' || c.status === 'OVERDUE')
      .reduce((acc, c) => acc + Number(c.amount), 0);

    // 3. Personnel & Today's Attendance
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const totalStaff = await prisma.user.count({
      where: {
        ...buildingFilter,
        role: { in: [Role.STAFF, Role.SECURITY] },
        isActive: true,
      },
    });

    const activeOnDuty = await prisma.attendance.count({
      where: {
        ...buildingFilter,
        date: today,
        status: { in: ['PRESENT', 'LATE'] },
      },
    });

    // 4. Issues & Complaints
    const activeComplaints = await prisma.issue.count({
      where: {
        ...buildingFilter,
        status: { in: ['OPEN', 'IN_PROGRESS'] },
      },
    });

    const criticalComplaints = await prisma.issue.count({
      where: {
        ...buildingFilter,
        status: { in: ['OPEN', 'IN_PROGRESS'] },
        priority: 'CRITICAL',
      },
    });

    const recentComplaints = await prisma.issue.findMany({
      where: buildingFilter,
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        reporter: { select: { id: true, name: true } },
        flat: { select: { flatNumber: true } },
      },
    });

    // 5. Recent Charges / Dues
    const recentCharges = await prisma.charge.findMany({
      where: buildingFilter,
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        flat: {
          select: {
            flatNumber: true,
            residents: {
              where: { isPrimaryOwner: true },
              include: { user: { select: { name: true } } },
              take: 1,
            },
          },
        },
      },
    });

    // 6. Gatekeeper counts
    const activeVisitors = await prisma.visitor.count({
      where: {
        ...buildingFilter,
        status: 'CHECKED_IN',
      },
    });

    const pendingDeliveries = await prisma.delivery.count({
      where: {
        ...buildingFilter,
        status: 'RECEIVED_AT_GATE',
      },
    });

    return {
      buildingId,
      totalFlats,
      occupiedFlats,
      vacantFlats,
      occupancyRate,
      totalBilled,
      totalPaid,
      totalPending,
      totalStaff,
      activeOnDuty,
      activeComplaints,
      criticalComplaints,
      activeVisitors,
      pendingDeliveries,
      recentComplaints: recentComplaints.map((i) => ({
        id: i.id,
        title: i.title,
        category: i.category,
        priority: i.priority,
        status: i.status,
        flatNumber: i.flat?.flatNumber || 'Common Area',
        reporterName: i.reporter?.name || 'Anonymous',
        createdAt: i.createdAt,
      })),
      recentCharges: recentCharges.map((c) => ({
        id: c.id,
        title: c.title,
        amount: Number(c.amount),
        status: c.status,
        dueDate: c.dueDate,
        flatNumber: c.flat.flatNumber,
        residentName: c.flat.residents[0]?.user.name || 'Occupant',
      })),
    };
  }

  /**
   * Create a new building (Admin only)
   */
  async createBuilding(adminId: string, input: CreateBuildingInput, ipAddress?: string) {
    const existing = await prisma.building.findUnique({
      where: { code: input.code },
    });

    if (existing) {
      throw new Error(`Building with code ${input.code} already exists`);
    }

    const building = await prisma.building.create({
      data: {
        name: input.name.trim(),
        code: input.code,
        location: `${input.city.trim()}, ${input.state.trim()}`,
        address: input.address.trim(),
        city: input.city.trim(),
        state: input.state.trim(),
        pincode: input.pincode.trim(),
        totalFloors: input.totalFloors,
        ownerId: adminId,
      },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'CREATE_BUILDING',
      resource: 'Building',
      resourceId: building.id,
      ipAddress,
      metadata: { code: building.code, name: building.name },
    });

    return building;
  }

  /**
   * Update building details (Admin only)
   */
  async updateBuilding(
    adminId: string,
    buildingId: string,
    input: UpdateBuildingInput,
    ipAddress?: string
  ) {
    await assertAdminOwnsBuilding(adminId, buildingId);

    const existing = await prisma.building.findUnique({
      where: { id: buildingId },
    });

    if (!existing) {
      throw new Error('Building not found');
    }

    if (input.code && input.code !== existing.code) {
      const codeTaken = await prisma.building.findUnique({
        where: { code: input.code },
      });
      if (codeTaken) {
        throw new Error(`Building code ${input.code} is already taken`);
      }
    }

    const updated = await prisma.building.update({
      where: { id: buildingId },
      data: {
        ...(input.name ? { name: input.name.trim() } : {}),
        ...(input.code ? { code: input.code } : {}),
        ...(input.address ? { address: input.address.trim() } : {}),
        ...(input.city ? { city: input.city.trim() } : {}),
        ...(input.state ? { state: input.state.trim() } : {}),
        ...(input.pincode ? { pincode: input.pincode.trim() } : {}),
        ...(input.totalFloors !== undefined ? { totalFloors: input.totalFloors } : {}),
      },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'UPDATE_BUILDING',
      resource: 'Building',
      resourceId: buildingId,
      ipAddress,
      metadata: input,
    });

    return updated;
  }
}

export const buildingsService = new BuildingsService();
