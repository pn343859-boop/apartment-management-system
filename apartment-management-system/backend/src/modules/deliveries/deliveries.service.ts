/**
 * Deliveries Service (Phase 10 Implementation)
 * Handles gatekeeper parcel logging, resident pickup alert notifications,
 * handover tracking, and audit logging.
 */

import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { DeliveryStatus, NotificationType, Role } from '@prisma/client';
import { LogDeliveryInput } from './deliveries.validation';
import { assertBuildingAccess } from '../../utils/tenantScope';

export class DeliveriesService {
  /**
   * Log parcel / courier delivery received at the gate
   */
  async logDeliveryAtGate(
    officerId: string,
    input: LogDeliveryInput,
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

    const delivery = await prisma.delivery.create({
      data: {
        buildingId: officer.buildingId,
        flatId: input.flatId,
        company: input.company.trim(),
        deliveryPerson: input.deliveryPerson?.trim() || null,
        trackingNo: input.trackingNo?.trim() || null,
        notes: input.notes?.trim() || null,
        status: DeliveryStatus.RECEIVED_AT_GATE,
        receivedAtGate: new Date(),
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
          type: NotificationType.DELIVERY,
          title: `Package Arrived: ${delivery.company}`,
          message: `A parcel from ${delivery.company} was received at the gate for unit ${flat.flatNumber}.${delivery.trackingNo ? ' Tracking No: ' + delivery.trackingNo : ''}`,
          metadata: {
            deliveryId: delivery.id,
            flatId: flat.id,
            company: delivery.company,
            trackingNo: delivery.trackingNo,
          },
        },
      });
    }

    // Record audit log
    await recordAuditLog({
      userId: officerId,
      action: 'DELIVERY_LOGGED',
      resource: 'Delivery',
      resourceId: delivery.id,
      ipAddress,
      metadata: {
        flatNumber: flat.flatNumber,
        company: delivery.company,
        trackingNo: delivery.trackingNo,
      },
    });

    return delivery;
  }

  /**
   * Mark parcel as collected / handed over to resident
   */
  async markDeliveryCollected(
    actorId: string,
    deliveryId: string,
    ipAddress?: string
  ) {
    const delivery = await prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: { flat: { select: { flatNumber: true } } },
    });

    if (!delivery) {
      throw new Error('Delivery record not found');
    }

    const actor = await prisma.user.findUnique({
      where: { id: actorId },
      select: {
        id: true,
        email: true,
        role: true,
        buildingId: true,
        residentProfile: { select: { flatId: true } },
      },
    });
    if (!actor) {
      throw new Error('User not found');
    }

    if (actor.role === Role.RESIDENT) {
      if (actor.residentProfile?.flatId !== delivery.flatId) {
        throw new Error('Access denied: You cannot collect a package belonging to another flat');
      }
    } else {
      await assertBuildingAccess(
        {
          userId: actor.id,
          email: actor.email,
          role: actor.role,
          buildingId: actor.buildingId,
        },
        delivery.buildingId
      );
    }

    if (delivery.status === DeliveryStatus.COLLECTED_BY_RESIDENT) {
      throw new Error('Delivery has already been marked as collected');
    }

    const updated = await prisma.delivery.update({
      where: { id: deliveryId },
      data: {
        status: DeliveryStatus.COLLECTED_BY_RESIDENT,
        collectedAt: new Date(),
      },
    });

    await recordAuditLog({
      userId: actorId,
      action: 'DELIVERY_COLLECTED',
      resource: 'Delivery',
      resourceId: updated.id,
      ipAddress,
      metadata: {
        company: delivery.company,
        flatNumber: delivery.flat.flatNumber,
        collectedAt: updated.collectedAt?.toISOString(),
      },
    });

    return updated;
  }

  /**
   * List pending packages held at the security gate
   */
  async getGateDeliveries(buildingId: string) {
    return prisma.delivery.findMany({
      where: {
        buildingId,
        status: DeliveryStatus.RECEIVED_AT_GATE,
      },
      include: {
        flat: { select: { flatNumber: true, floor: true } },
      },
      orderBy: { receivedAtGate: 'desc' },
    });
  }
}

export const deliveriesService = new DeliveriesService();
