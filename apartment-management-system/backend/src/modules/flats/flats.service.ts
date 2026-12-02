/**
 * Flats Service (Phase 6 Implementation)
 * Handles flat creation, occupancy tracking, resident mapping,
 * and building tenant boundary enforcement.
 */

import { Role } from '@prisma/client';
import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { AuthUserPayload } from '../../@types/express';
import { CreateFlatInput, UpdateFlatInput } from './flats.validation';
import { assertBuildingAccess, assertAdminOwnsBuilding } from '../../utils/tenantScope';

export class FlatsService {
  /**
   * List flats within a building with occupancy status
   * Enforces building tenant isolation for all roles including Admin.
   */
  async listFlatsByBuilding(buildingId: string, user: AuthUserPayload) {
    await assertBuildingAccess(user, buildingId);

    const flats = await prisma.flat.findMany({
      where: { buildingId },
      include: {
        residents: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        _count: {
          select: {
            charges: { where: { status: { in: ['PENDING', 'OVERDUE'] } } },
            issues: { where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } },
          },
        },
      },
      orderBy: [{ floor: 'asc' }, { flatNumber: 'asc' }],
    });

    return flats.map((flat) => ({
      id: flat.id,
      buildingId: flat.buildingId,
      flatNumber: flat.flatNumber,
      floor: flat.floor,
      block: flat.block,
      bhkType: flat.bhkType,
      areaSqFt: flat.areaSqFt,
      isOccupied: flat.residents.length > 0,
      totalResidents: flat.residents.length,
      primaryOwner:
        flat.residents.find((r) => r.isPrimaryOwner)?.user?.name ||
        flat.residents[0]?.user?.name ||
        null,
      residents: flat.residents.map((r) => ({
        id: r.id,
        userId: r.userId,
        name: r.user.name,
        email: user.role === Role.ADMIN || user.flatId === flat.id ? r.user.email : undefined,
        phone: user.role === Role.ADMIN || user.flatId === flat.id ? r.user.phone : undefined,
        isPrimaryOwner: r.isPrimaryOwner,
        moveInDate: r.moveInDate,
      })),
      pendingChargesCount: flat._count.charges,
      activeIssuesCount: flat._count.issues,
    }));
  }

  /**
   * Get single flat details by ID
   */
  async getFlatById(flatId: string, user: AuthUserPayload) {
    const flat = await prisma.flat.findUnique({
      where: { id: flatId },
      include: {
        building: { select: { id: true, name: true, code: true } },
        residents: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        charges: {
          take: 5,
          orderBy: { dueDate: 'desc' },
        },
      },
    });

    if (!flat) {
      throw new Error('Flat not found');
    }

    await assertBuildingAccess(user, flat.buildingId);

    return {
      id: flat.id,
      flatNumber: flat.flatNumber,
      floor: flat.floor,
      block: flat.block,
      bhkType: flat.bhkType,
      areaSqFt: flat.areaSqFt,
      building: flat.building,
      isOccupied: flat.residents.length > 0,
      residents: flat.residents.map((r) => ({
        id: r.id,
        name: r.user.name,
        email: user.role === Role.ADMIN || user.flatId === flat.id ? r.user.email : undefined,
        phone: user.role === Role.ADMIN || user.flatId === flat.id ? r.user.phone : undefined,
        isPrimaryOwner: r.isPrimaryOwner,
        moveInDate: r.moveInDate,
      })),
      recentCharges: flat.charges,
    };
  }

  /**
   * Create a new flat within a building (Admin only)
   */
  async createFlat(adminId: string, input: CreateFlatInput, ipAddress?: string) {
    await assertAdminOwnsBuilding(adminId, input.buildingId);

    const building = await prisma.building.findUnique({
      where: { id: input.buildingId },
    });

    if (!building) {
      throw new Error('Building not found');
    }

    const existing = await prisma.flat.findUnique({
      where: {
        buildingId_flatNumber: {
          buildingId: input.buildingId,
          flatNumber: input.flatNumber,
        },
      },
    });

    if (existing) {
      throw new Error(
        `Flat ${input.flatNumber} already exists in ${building.name}`
      );
    }

    const flat = await prisma.flat.create({
      data: {
        buildingId: input.buildingId,
        flatNumber: input.flatNumber,
        floor: input.floor,
        block: input.block || null,
        bhkType: input.bhkType || null,
        areaSqFt: input.areaSqFt || null,
      },
      include: {
        building: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'CREATE_FLAT',
      resource: 'Flat',
      resourceId: flat.id,
      ipAddress,
      metadata: {
        buildingCode: building.code,
        flatNumber: flat.flatNumber,
        floor: flat.floor,
      },
    });

    return flat;
  }

  /**
   * Update flat details (Admin only)
   */
  async updateFlat(
    adminId: string,
    flatId: string,
    input: UpdateFlatInput,
    ipAddress?: string
  ) {
    const existing = await prisma.flat.findUnique({
      where: { id: flatId },
    });

    if (!existing) {
      throw new Error('Flat not found');
    }

    await assertAdminOwnsBuilding(adminId, existing.buildingId);

    if (input.flatNumber && input.flatNumber !== existing.flatNumber) {
      const duplicate = await prisma.flat.findUnique({
        where: {
          buildingId_flatNumber: {
            buildingId: existing.buildingId,
            flatNumber: input.flatNumber,
          },
        },
      });
      if (duplicate) {
        throw new Error(`Flat ${input.flatNumber} already exists in this building`);
      }
    }

    const updated = await prisma.flat.update({
      where: { id: flatId },
      data: {
        ...(input.flatNumber ? { flatNumber: input.flatNumber } : {}),
        ...(input.floor !== undefined ? { floor: input.floor } : {}),
        ...(input.block !== undefined ? { block: input.block } : {}),
        ...(input.bhkType !== undefined ? { bhkType: input.bhkType } : {}),
        ...(input.areaSqFt !== undefined ? { areaSqFt: input.areaSqFt } : {}),
      },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'UPDATE_FLAT',
      resource: 'Flat',
      resourceId: flatId,
      ipAddress,
      metadata: input,
    });

    return updated;
  }

  /**
   * Get resident unit info, building, and co-residents
   */
  async getResidentMyFlat(userId: string) {
    const resident = await prisma.residentProfile.findUnique({
      where: { userId },
      include: {
        flat: {
          include: {
            building: true,
            residents: {
              include: {
                user: { select: { id: true, name: true, phone: true } },
              },
            },
          },
        },
      },
    });

    if (!resident || !resident.flat) {
      throw new Error('No apartment unit assigned to this resident account');
    }

    return {
      flatId: resident.flat.id,
      flatNumber: resident.flat.flatNumber,
      floor: resident.flat.floor,
      block: resident.flat.block,
      bhkType: resident.flat.bhkType,
      areaSqFt: resident.flat.areaSqFt,
      building: resident.flat.building,
      isPrimaryOwner: resident.isPrimaryOwner,
      moveInDate: resident.moveInDate,
      coResidents: resident.flat.residents.map((r) => ({
        id: r.id,
        userId: r.userId,
        name: r.user.name,
        isPrimaryOwner: r.isPrimaryOwner,
        moveInDate: r.moveInDate,
      })),
    };
  }

  /**
   * Get full dashboard overview data for Resident
   */
  async getResidentOverview(userId: string) {
    const unit = await this.getResidentMyFlat(userId);
    const flatId = unit.flatId;
    const buildingId = unit.building.id;

    const [
      pendingCharges,
      recentPaidCharges,
      gateDeliveries,
      activeVisitors,
      activeIssues,
      recentNotices,
      notifications,
      unreadNotifCount,
    ] = await Promise.all([
      prisma.charge.findMany({
        where: {
          flatId,
          status: { in: ['PENDING', 'OVERDUE'] },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.charge.findMany({
        where: {
          flatId,
          status: 'PAID',
        },
        take: 3,
        orderBy: { updatedAt: 'desc' },
        include: { payments: { take: 1, orderBy: { paidAt: 'desc' } } },
      }),
      prisma.delivery.findMany({
        where: {
          flatId,
          status: 'RECEIVED_AT_GATE',
        },
        orderBy: { receivedAtGate: 'desc' },
      }),
      prisma.visitor.findMany({
        where: {
          flatId,
          status: 'CHECKED_IN',
        },
        orderBy: { entryTime: 'desc' },
      }),
      prisma.issue.findMany({
        where: {
          flatId,
        },
        orderBy: { createdAt: 'desc' },
        include: {
          assignedTo: {
            select: {
              name: true,
              phone: true,
              staffProfile: { select: { designation: true } },
            },
          },
        },
      }),
      prisma.notice.findMany({
        where: {
          buildingId,
          audience: { in: ['ALL', 'RESIDENTS'] },
        },
        take: 3,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.findMany({
        where: { userId },
        take: 10,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    const totalPendingDues = pendingCharges.reduce(
      (acc, c) => acc + Number(c.amount),
      0
    );

    return {
      unit,
      financials: {
        totalPendingDues,
        pendingCharges: pendingCharges.map((c) => ({
          id: c.id,
          title: c.title,
          amount: Number(c.amount),
          dueDate: c.dueDate,
          status: c.status,
          type: c.type,
          description: c.description,
        })),
        recentPaidCharges: recentPaidCharges.map((c) => ({
          id: c.id,
          title: c.title,
          amount: Number(c.amount),
          transactionRef: c.payments[0]?.transactionRef || 'N/A',
          paidAt: c.payments[0]?.paidAt || c.updatedAt,
        })),
      },
      deliveries: gateDeliveries,
      visitors: activeVisitors,
      issues: activeIssues,
      notices: recentNotices,
      notifications,
      unreadNotifCount,
    };
  }

  /**
   * Report an issue/complaint from resident
   */
  async reportResidentIssue(
    userId: string,
    data: {
      title: string;
      description: string;
      category: any;
      priority?: any;
    },
    ipAddress?: string
  ) {
    const unit = await this.getResidentMyFlat(userId);

    const issue = await prisma.issue.create({
      data: {
        title: data.title.trim(),
        description: data.description.trim(),
        category: data.category,
        priority: data.priority || 'MEDIUM',
        status: 'OPEN',
        buildingId: unit.building.id,
        flatId: unit.flatId,
        reporterId: userId,
      },
    });

    await recordAuditLog({
      userId,
      action: 'REPORT_ISSUE',
      resource: 'Issue',
      resourceId: issue.id,
      ipAddress,
      metadata: {
        unit: unit.flatNumber,
        category: issue.category,
        priority: issue.priority,
      },
    });

    return issue;
  }
}

export const flatsService = new FlatsService();
