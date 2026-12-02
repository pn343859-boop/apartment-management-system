/**
 * Visitors Service (Phase 10 Implementation)
 * Handles gatekeeper visitor entry logging, resident alert notification,
 * exit tracking, and security officer overview.
 */

import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { attendanceService } from '../attendance/attendance.service';
import { VisitorStatus, DeliveryStatus, NotificationType } from '@prisma/client';
import { CheckInVisitorInput } from './visitors.validation';
import { assertBuildingAccess } from '../../utils/tenantScope';

export class VisitorsService {
  /**
   * Get full security command center overview
   */
  async getSecurityOverview(userId: string) {
    const officer = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        securityProfile: true,
        building: true,
      },
    });

    if (!officer) {
      throw new Error('Security officer not found');
    }

    const buildingId = officer.buildingId;
    if (!buildingId) {
      throw new Error('Officer is not assigned to any building');
    }

    const [attendanceToday, activeVisitors, gateDeliveries, flats, notices] =
      await Promise.all([
        attendanceService.getMyAttendanceToday(userId),
        prisma.visitor.findMany({
          where: {
            buildingId,
            status: VisitorStatus.CHECKED_IN,
          },
          include: {
            flat: { select: { id: true, flatNumber: true, floor: true, block: true } },
          },
          orderBy: { entryTime: 'desc' },
        }),
        prisma.delivery.findMany({
          where: {
            buildingId,
            status: DeliveryStatus.RECEIVED_AT_GATE,
          },
          include: {
            flat: { select: { id: true, flatNumber: true, floor: true, block: true } },
          },
          orderBy: { receivedAtGate: 'desc' },
        }),
        prisma.flat.findMany({
          where: { buildingId },
          select: { id: true, flatNumber: true, floor: true, block: true },
          orderBy: { flatNumber: 'asc' },
        }),
        prisma.notice.findMany({
          where: {
            buildingId,
            audience: { in: ['ALL', 'SECURITY'] },
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
        }),
      ]);

    return {
      officer: {
        id: officer.id,
        name: officer.name,
        email: officer.email,
        phone: officer.phone,
        badgeNumber: officer.securityProfile?.badgeNumber || 'N/A',
        agencyName: officer.securityProfile?.agencyName || 'In-House Security',
        assignedShift: officer.securityProfile?.assignedShift || 'MORNING',
        monthlySalary: officer.securityProfile ? Number(officer.securityProfile.monthlySalary) : 0,
        building: officer.building,
      },
      attendance: attendanceToday,
      stats: {
        activeVisitorsCount: activeVisitors.length,
        gateDeliveriesCount: gateDeliveries.length,
        totalFlatsInBuilding: flats.length,
      },
      activeVisitors: activeVisitors.map((v) => ({
        id: v.id,
        name: v.name,
        phone: v.phone,
        purpose: v.purpose,
        vehicleNo: v.vehicleNo,
        entryTime: v.entryTime,
        status: v.status,
        notes: v.notes,
        flatNumber: v.flat.flatNumber,
        flatId: v.flat.id,
      })),
      gateDeliveries: gateDeliveries.map((d) => ({
        id: d.id,
        company: d.company,
        deliveryPerson: d.deliveryPerson,
        trackingNo: d.trackingNo,
        receivedAtGate: d.receivedAtGate,
        status: d.status,
        notes: d.notes,
        flatNumber: d.flat.flatNumber,
        flatId: d.flat.id,
      })),
      flats,
      notices: notices.map((n) => ({
        id: n.id,
        title: n.title,
        content: n.content,
        priority: n.priority,
        createdAt: n.createdAt,
      })),
    };
  }

  /**
   * Log visitor entry at gate and notify flat residents
   */
  async checkInVisitor(
    officerId: string,
    input: CheckInVisitorInput,
    ipAddress?: string
  ) {
    const officer = await prisma.user.findUnique({
      where: { id: officerId },
      select: { buildingId: true, name: true },
    });

    if (!officer || !officer.buildingId) {
      throw new Error('Authorized officer or building not found');
    }

    const flat = await prisma.flat.findFirst({
      where: { id: input.flatId, buildingId: officer.buildingId },
      include: {
        residents: { select: { userId: true } },
      },
    });

    if (!flat) {
      throw new Error('Target flat does not exist in this building');
    }

    const visitor = await prisma.visitor.create({
      data: {
        buildingId: officer.buildingId,
        flatId: input.flatId,
        name: input.name.trim(),
        phone: input.phone?.trim() || null,
        purpose: input.purpose.trim(),
        vehicleNo: input.vehicleNo?.trim().toUpperCase() || null,
        notes: input.notes?.trim() || null,
        status: VisitorStatus.CHECKED_IN,
        entryTime: new Date(),
      },
      include: {
        flat: { select: { flatNumber: true } },
      },
    });

    // Notify all residents residing in this flat
    for (const resident of flat.residents) {
      await prisma.notification.create({
        data: {
          userId: resident.userId,
          type: NotificationType.VISITOR,
          title: `Visitor Arrived: ${visitor.name}`,
          message: `${visitor.name} has arrived at the security gate for unit ${flat.flatNumber}. Purpose: ${visitor.purpose}.${visitor.vehicleNo ? ' Vehicle: ' + visitor.vehicleNo : ''}`,
          metadata: {
            visitorId: visitor.id,
            flatId: flat.id,
            vehicleNo: visitor.vehicleNo,
          },
        },
      });
    }

    // Record audit log
    await recordAuditLog({
      userId: officerId,
      action: 'VISITOR_CHECK_IN',
      resource: 'Visitor',
      resourceId: visitor.id,
      ipAddress,
      metadata: {
        flatNumber: flat.flatNumber,
        visitorName: visitor.name,
        purpose: visitor.purpose,
      },
    });

    return visitor;
  }

  /**
   * Log visitor checkout / departure
   */
  async checkOutVisitor(
    officerId: string,
    visitorId: string,
    ipAddress?: string
  ) {
    const visitor = await prisma.visitor.findUnique({
      where: { id: visitorId },
      include: { flat: { select: { flatNumber: true } } },
    });

    if (!visitor) {
      throw new Error('Visitor record not found');
    }

    const officer = await prisma.user.findUnique({
      where: { id: officerId },
      select: { id: true, email: true, role: true, buildingId: true },
    });
    if (!officer) {
      throw new Error('Authorized officer not found');
    }
    await assertBuildingAccess(
      {
        userId: officer.id,
        email: officer.email,
        role: officer.role,
        buildingId: officer.buildingId,
      },
      visitor.buildingId
    );

    if (visitor.status === VisitorStatus.CHECKED_OUT) {
      throw new Error('Visitor has already checked out');
    }

    const updated = await prisma.visitor.update({
      where: { id: visitorId },
      data: {
        status: VisitorStatus.CHECKED_OUT,
        exitTime: new Date(),
      },
    });

    await recordAuditLog({
      userId: officerId,
      action: 'VISITOR_CHECK_OUT',
      resource: 'Visitor',
      resourceId: updated.id,
      ipAddress,
      metadata: {
        visitorName: visitor.name,
        flatNumber: visitor.flat.flatNumber,
        exitTime: updated.exitTime?.toISOString(),
      },
    });

    return updated;
  }

  /**
   * List active visitors in building
   */
  async getActiveVisitors(buildingId: string) {
    return prisma.visitor.findMany({
      where: {
        buildingId,
        status: VisitorStatus.CHECKED_IN,
      },
      include: {
        flat: { select: { flatNumber: true, floor: true } },
      },
      orderBy: { entryTime: 'desc' },
    });
  }
}

export const visitorsService = new VisitorsService();
