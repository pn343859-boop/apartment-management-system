/**
 * Payments & Financial Service (Phase 8 Implementation)
 * Handles resident billing records, ACID transaction payment processing,
 * dual resident/admin in-app notifications, and audit logging.
 */

import { Role, ChargeStatus, PaymentStatus, NotificationType, ChargeType } from '@prisma/client';
import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import {
  ProcessPaymentInput,
  CreateChargeInput,
  GenerateBulkChargesInput,
  ScanOverdueChargesInput,
  WaiveChargeInput,
} from './payments.validation';
import { assertAdminOwnsBuilding, getBuildingAdminIds } from '../../utils/tenantScope';

export class PaymentsService {
  /**
   * Get all dues and payment history for the authenticated resident
   */
  async getResidentCharges(userId: string) {
    const residentProfile = await prisma.residentProfile.findUnique({
      where: { userId },
      include: {
        flat: {
          include: {
            building: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    if (!residentProfile) {
      throw new Error('Resident profile or assigned unit not found');
    }

    const flatId = residentProfile.flatId;

    const [pendingCharges, paidCharges] = await Promise.all([
      prisma.charge.findMany({
        where: {
          flatId,
          status: { in: [ChargeStatus.PENDING, ChargeStatus.OVERDUE] },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.charge.findMany({
        where: {
          flatId,
          status: ChargeStatus.PAID,
        },
        include: {
          payments: {
            orderBy: { paidAt: 'desc' },
          },
        },
        orderBy: { dueDate: 'desc' },
      }),
    ]);

    const totalPendingAmount = pendingCharges.reduce(
      (acc, c) => acc + Number(c.amount),
      0
    );
    const totalPaidAmount = paidCharges.reduce(
      (acc, c) => acc + Number(c.amount),
      0
    );

    return {
      flat: residentProfile.flat,
      totalPendingAmount,
      totalPaidAmount,
      pendingCharges: pendingCharges.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        type: c.type,
        amount: Number(c.amount),
        dueDate: c.dueDate,
        status: c.status,
        createdAt: c.createdAt,
      })),
      paidCharges: paidCharges.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        type: c.type,
        amount: Number(c.amount),
        dueDate: c.dueDate,
        status: c.status,
        payments: c.payments.map((p) => ({
          id: p.id,
          amountPaid: Number(p.amountPaid),
          transactionRef: p.transactionRef,
          paymentMethod: p.paymentMethod,
          paidAt: p.paidAt,
        })),
      })),
    };
  }

  /**
   * Process payment with atomic PostgreSQL transaction
   */
  async processPayment(userId: string, input: ProcessPaymentInput, ipAddress?: string) {
    const resident = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        residentProfile: {
          include: { flat: true },
        },
      },
    });

    if (!resident || !resident.residentProfile) {
      throw new Error('Resident profile not found');
    }

    const flatId = resident.residentProfile.flatId;

    const charge = await prisma.charge.findUnique({
      where: { id: input.chargeId },
      include: {
        flat: true,
        building: true,
      },
    });

    if (!charge) {
      throw new Error('Charge record not found');
    }

    // Security check: Resident cannot pay for someone else's flat
    if (charge.flatId !== flatId) {
      throw new Error('Access denied: You cannot make payments for another apartment unit');
    }

    if (charge.status === ChargeStatus.PAID) {
      throw new Error('This charge has already been settled and paid');
    }

    if (charge.status === ChargeStatus.CANCELLED) {
      throw new Error('This charge has been waived or cancelled by management');
    }

    const transactionRef = `TXN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    // Execute atomic PostgreSQL ACID transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Payment record
      const payment = await tx.payment.create({
        data: {
          chargeId: charge.id,
          userId,
          amountPaid: charge.amount,
          status: PaymentStatus.SUCCESS,
          transactionRef,
          paymentMethod: input.paymentMethod || 'SIMULATED_UPI',
          notes: input.notes || 'Simulated in-app society payment',
        },
      });

      // 2. Update Charge status
      const updatedCharge = await tx.charge.update({
        where: { id: charge.id },
        data: { status: ChargeStatus.PAID },
      });

      // 3. Create In-App Notification for Resident
      await tx.notification.create({
        data: {
          userId,
          type: NotificationType.PAYMENT_SUCCESS,
          title: `Payment Receipt: Rs. ${Number(charge.amount).toLocaleString()}`,
          message: `Your payment for "${charge.title}" was successful. Reference: ${transactionRef}`,
          metadata: {
            chargeId: charge.id,
            transactionRef,
            amount: Number(charge.amount),
          },
        },
      });

      // 4. Create In-App Notification for Admins responsible for this building only
      const adminIds = await getBuildingAdminIds(charge.buildingId, tx);

      for (const adminId of adminIds) {
        await tx.notification.create({
          data: {
            userId: adminId,
            type: NotificationType.PAYMENT_SUCCESS,
            title: `Payment Received: Unit ${charge.flat.flatNumber}`,
            message: `${resident.name} paid Rs. ${Number(charge.amount).toLocaleString()} for "${charge.title}" (${charge.building.code}).`,
            metadata: {
              chargeId: charge.id,
              transactionRef,
              residentId: userId,
            },
          },
        });
      }

      return { payment, updatedCharge };
    });

    // 5. Record Audit Log
    await recordAuditLog({
      userId,
      action: 'PAYMENT',
      resource: 'Payment',
      resourceId: result.payment.id,
      ipAddress,
      metadata: {
        chargeId: charge.id,
        amount: Number(charge.amount),
        transactionRef,
        unit: charge.flat.flatNumber,
      },
    });

    return {
      paymentId: result.payment.id,
      transactionRef,
      amountPaid: Number(result.payment.amountPaid),
      paymentMethod: result.payment.paymentMethod,
      paidAt: result.payment.paidAt,
      chargeTitle: charge.title,
      status: 'PAID',
    };
  }

  /**
   * Create a charge (Admin only)
   */
  async createCharge(adminId: string, input: CreateChargeInput, ipAddress?: string) {
    await assertAdminOwnsBuilding(adminId, input.buildingId);

    const flat = await prisma.flat.findFirst({
      where: { id: input.flatId, buildingId: input.buildingId },
      include: {
        residents: { select: { userId: true } },
      },
    });

    if (!flat) {
      throw new Error('Flat not found in specified building');
    }

    const charge = await prisma.charge.create({
      data: {
        buildingId: input.buildingId,
        flatId: input.flatId,
        type: input.type,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        amount: input.amount,
        dueDate: new Date(input.dueDate),
        status: ChargeStatus.PENDING,
      },
    });

    // Send notifications to residents in that unit
    for (const resident of flat.residents) {
      await prisma.notification.create({
        data: {
          userId: resident.userId,
          type: NotificationType.PAYMENT_REMINDER,
          title: `New Charge Billed: Rs. ${input.amount}`,
          message: `A new charge "${input.title}" of Rs. ${input.amount} has been billed to your flat. Due date: ${new Date(input.dueDate).toLocaleDateString()}.`,
          metadata: { chargeId: charge.id },
        },
      });
    }

    await recordAuditLog({
      userId: adminId,
      action: 'CREATE_CHARGE',
      resource: 'Charge',
      resourceId: charge.id,
      ipAddress,
      metadata: input,
    });

    return charge;
  }

  /**
   * Bulk generate society charges across flats (Admin only)
   */
  async generateBulkCharges(
    adminId: string,
    input: GenerateBulkChargesInput,
    ipAddress?: string
  ) {
    await assertAdminOwnsBuilding(adminId, input.buildingId);

    const building = await prisma.building.findUnique({
      where: { id: input.buildingId },
    });

    if (!building) {
      throw new Error('Building not found');
    }

    const flats = await prisma.flat.findMany({
      where: {
        buildingId: input.buildingId,
        ...(input.targetFilter === 'OCCUPIED_ONLY'
          ? { residents: { some: {} } }
          : {}),
      },
      include: {
        residents: { select: { userId: true } },
      },
      orderBy: { flatNumber: 'asc' },
    });

    if (flats.length === 0) {
      throw new Error('No units match the target filter in this building');
    }

    // Check existing charges with the same title to avoid double billing
    const existingCharges = await prisma.charge.findMany({
      where: {
        buildingId: input.buildingId,
        title: input.title.trim(),
      },
      select: { flatId: true },
    });

    const alreadyBilledIds = new Set(existingCharges.map((c) => c.flatId));
    const flatsToBill = flats.filter((f) => !alreadyBilledIds.has(f.id));

    if (flatsToBill.length === 0) {
      throw new Error(`All target flats have already been billed for "${input.title}"`);
    }

    const dueDate = new Date(input.dueDate);

    // Atomically generate charges and dispatch resident notifications
    const createdCharges = await prisma.$transaction(async (tx) => {
      const generated: any[] = [];

      for (const flat of flatsToBill) {
        const flatArea = flat.areaSqFt || 1000;
        const chargeAmount =
          input.billingMode === 'PER_SQFT'
            ? Math.round(Number(input.amount) * flatArea * 100) / 100
            : Number(input.amount);

        const charge = await tx.charge.create({
          data: {
            buildingId: input.buildingId,
            flatId: flat.id,
            type: input.type,
            title: input.title.trim(),
            description:
              input.description?.trim() ||
              (input.billingMode === 'PER_SQFT'
                ? `Calculated at Rs. ${input.amount}/sqft for ${flatArea} sq.ft.`
                : 'Standard society maintenance assessment'),
            amount: chargeAmount,
            dueDate,
            status: ChargeStatus.PENDING,
          },
        });

        generated.push(charge);

        // Notify residents of the flat
        for (const resident of flat.residents) {
          await tx.notification.create({
            data: {
              userId: resident.userId,
              type: NotificationType.PAYMENT_REMINDER,
              title: `Maintenance Bill: Rs. ${chargeAmount.toLocaleString()}`,
              message: `A new ${input.type.toLowerCase().replace('_', ' ')} charge "${input.title}" of Rs. ${chargeAmount.toLocaleString()} has been billed to unit ${flat.flatNumber}. Due date: ${dueDate.toLocaleDateString()}.`,
              metadata: {
                chargeId: charge.id,
                amount: chargeAmount,
                type: input.type,
              },
            },
          });
        }
      }

      return generated;
    });

    const totalAmount = createdCharges.reduce((acc, c) => acc + Number(c.amount), 0);

    // Record audit log
    await recordAuditLog({
      userId: adminId,
      action: 'BULK_CHARGE_GENERATION',
      resource: 'Charge',
      ipAddress,
      metadata: {
        buildingId: input.buildingId,
        buildingName: building.name,
        title: input.title,
        type: input.type,
        billingMode: input.billingMode,
        baseAmount: input.amount,
        unitsBilled: createdCharges.length,
        skippedCount: flats.length - flatsToBill.length,
        totalAmount,
      },
    });

    return {
      buildingId: input.buildingId,
      buildingName: building.name,
      title: input.title,
      count: createdCharges.length,
      skippedCount: flats.length - flatsToBill.length,
      totalAmount,
      charges: createdCharges,
    };
  }

  /**
   * Scan overdue charges and optionally apply late fees (Admin only)
   */
  async scanOverdueCharges(
    adminId: string,
    input: ScanOverdueChargesInput,
    ipAddress?: string
  ) {
    await assertAdminOwnsBuilding(adminId, input.buildingId);

    const now = new Date();

    const pendingOverdue = await prisma.charge.findMany({
      where: {
        buildingId: input.buildingId,
        status: ChargeStatus.PENDING,
        dueDate: { lt: now },
      },
      include: {
        flat: {
          include: {
            residents: { select: { userId: true } },
          },
        },
      },
    });

    let lateFeesCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const charge of pendingOverdue) {
        // Mark charge OVERDUE
        await tx.charge.update({
          where: { id: charge.id },
          data: { status: ChargeStatus.OVERDUE },
        });

        // Optionally apply late fee
        if (input.applyLateFee) {
          const penaltyAmount =
            input.lateFeeAmount ||
            Math.round(
              (Number(charge.amount) * ((input.lateFeePercentage || 5) / 100)) * 100
            ) / 100;

          const lateFeeTitle = `Late Fee: ${charge.title}`;

          // Check if late fee for this title already exists
          const existingLateFee = await tx.charge.findFirst({
            where: {
              flatId: charge.flatId,
              title: lateFeeTitle,
            },
          });

          if (!existingLateFee && penaltyAmount > 0) {
            const lateFeeDueDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

            const lateFeeCharge = await tx.charge.create({
              data: {
                buildingId: charge.buildingId,
                flatId: charge.flatId,
                type: ChargeType.LATE_FEE,
                title: lateFeeTitle,
                description: `Late payment penalty assessed for overdue invoice: ${charge.title}`,
                amount: penaltyAmount,
                dueDate: lateFeeDueDate,
                status: ChargeStatus.PENDING,
              },
            });

            lateFeesCount++;

            // Alert residents
            for (const resident of charge.flat.residents) {
              await tx.notification.create({
                data: {
                  userId: resident.userId,
                  type: NotificationType.PAYMENT_REMINDER,
                  title: `Late Fee Penalty Assessed: Rs. ${penaltyAmount}`,
                  message: `Your payment for "${charge.title}" is overdue. A late fee penalty of Rs. ${penaltyAmount} has been applied.`,
                  metadata: {
                    originalChargeId: charge.id,
                    lateFeeChargeId: lateFeeCharge.id,
                    amount: penaltyAmount,
                  },
                },
              });
            }
          }
        }
      }
    });

    await recordAuditLog({
      userId: adminId,
      action: 'SCAN_OVERDUE_CHARGES',
      resource: 'Charge',
      ipAddress,
      metadata: {
        buildingId: input.buildingId,
        scannedOverdueCount: pendingOverdue.length,
        lateFeesCount,
        appliedLateFee: input.applyLateFee,
      },
    });

    return {
      buildingId: input.buildingId,
      scannedOverdueCount: pendingOverdue.length,
      lateFeesCount,
    };
  }

  /**
   * Admin Financial Ledger & Overview
   */
  async getAdminFinancialOverview(
    adminId: string,
    buildingId: string,
    query?: { status?: string; type?: string; searchQuery?: string }
  ) {
    await assertAdminOwnsBuilding(adminId, buildingId);

    const building = await prisma.building.findUnique({
      where: { id: buildingId },
    });

    if (!building) {
      throw new Error('Building not found');
    }

    const allCharges = await prisma.charge.findMany({
      where: { buildingId },
      include: {
        flat: {
          include: {
            residents: {
              include: {
                user: { select: { id: true, name: true, email: true, phone: true } },
              },
            },
          },
        },
        payments: {
          orderBy: { paidAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ dueDate: 'desc' }, { createdAt: 'desc' }],
    });

    // Compute aggregate metrics
    const nonCancelled = allCharges.filter((c) => c.status !== ChargeStatus.CANCELLED);
    const totalBilledAmount = nonCancelled.reduce((acc, c) => acc + Number(c.amount), 0);

    const paidCharges = allCharges.filter((c) => c.status === ChargeStatus.PAID);
    const totalCollectedAmount = paidCharges.reduce((acc, c) => acc + Number(c.amount), 0);

    const pendingCharges = allCharges.filter((c) => c.status === ChargeStatus.PENDING);
    const totalPendingAmount = pendingCharges.reduce((acc, c) => acc + Number(c.amount), 0);

    const overdueCharges = allCharges.filter((c) => c.status === ChargeStatus.OVERDUE);
    const totalOverdueAmount = overdueCharges.reduce((acc, c) => acc + Number(c.amount), 0);

    const cancelledCharges = allCharges.filter((c) => c.status === ChargeStatus.CANCELLED);
    const totalCancelledAmount = cancelledCharges.reduce((acc, c) => acc + Number(c.amount), 0);

    const collectionRate =
      totalBilledAmount > 0
        ? Math.round((totalCollectedAmount / totalBilledAmount) * 1000) / 10
        : 0;

    // Filter charges according to query
    let filteredCharges = allCharges;

    if (query?.status && query.status !== 'ALL') {
      filteredCharges = filteredCharges.filter((c) => c.status === query.status);
    }

    if (query?.type && query.type !== 'ALL') {
      filteredCharges = filteredCharges.filter((c) => c.type === query.type);
    }

    if (query?.searchQuery && query.searchQuery.trim()) {
      const q = query.searchQuery.trim().toLowerCase();
      filteredCharges = filteredCharges.filter(
        (c) =>
          c.flat.flatNumber.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.flat.residents.some((r) => r.user.name.toLowerCase().includes(q))
      );
    }

    return {
      buildingId,
      buildingName: building.name,
      metrics: {
        totalBilledAmount,
        totalCollectedAmount,
        totalPendingAmount,
        totalOverdueAmount,
        totalCancelledAmount,
        collectionRate,
        totalChargesCount: nonCancelled.length,
        pendingCount: pendingCharges.length,
        overdueCount: overdueCharges.length,
        paidCount: paidCharges.length,
      },
      charges: filteredCharges.map((c) => ({
        id: c.id,
        flatId: c.flatId,
        flatNumber: c.flat.flatNumber,
        floor: c.flat.floor,
        bhkType: c.flat.bhkType,
        areaSqFt: c.flat.areaSqFt,
        primaryResident: c.flat.residents[0]?.user?.name || null,
        primaryPhone: c.flat.residents[0]?.user?.phone || null,
        type: c.type,
        title: c.title,
        description: c.description,
        amount: Number(c.amount),
        dueDate: c.dueDate,
        status: c.status,
        createdAt: c.createdAt,
        payment: c.payments[0]
          ? {
              id: c.payments[0].id,
              amountPaid: Number(c.payments[0].amountPaid),
              transactionRef: c.payments[0].transactionRef,
              paymentMethod: c.payments[0].paymentMethod,
              paidAt: c.payments[0].paidAt,
            }
          : null,
      })),
    };
  }

  /**
   * Waive or cancel a charge (Admin only)
   */
  async waiveCharge(
    adminId: string,
    chargeId: string,
    input: WaiveChargeInput,
    ipAddress?: string
  ) {
    const charge = await prisma.charge.findUnique({
      where: { id: chargeId },
      include: {
        flat: {
          include: {
            residents: { select: { userId: true } },
          },
        },
      },
    });

    if (!charge) {
      throw new Error('Charge record not found');
    }

    await assertAdminOwnsBuilding(adminId, charge.buildingId);

    if (charge.status === ChargeStatus.PAID) {
      throw new Error('Cannot waive a charge that has already been settled and paid');
    }

    if (charge.status === ChargeStatus.CANCELLED) {
      throw new Error('Charge is already cancelled or waived');
    }

    const updatedCharge = await prisma.charge.update({
      where: { id: chargeId },
      data: {
        status: ChargeStatus.CANCELLED,
        description: charge.description
          ? `${charge.description} [Waived: ${input.reason.trim()}]`
          : `[Waived: ${input.reason.trim()}]`,
      },
    });

    // Notify residents
    for (const resident of charge.flat.residents) {
      await prisma.notification.create({
        data: {
          userId: resident.userId,
          type: NotificationType.NOTICE,
          title: `Charge Waived: ${charge.title}`,
          message: `The charge "${charge.title}" of Rs. ${Number(charge.amount).toLocaleString()} for unit ${charge.flat.flatNumber} has been waived by management. Reason: ${input.reason.trim()}`,
          metadata: {
            chargeId: charge.id,
            reason: input.reason.trim(),
          },
        },
      });
    }

    await recordAuditLog({
      userId: adminId,
      action: 'WAIVE_CHARGE',
      resource: 'Charge',
      resourceId: charge.id,
      ipAddress,
      metadata: {
        chargeId: charge.id,
        amount: Number(charge.amount),
        unit: charge.flat.flatNumber,
        reason: input.reason.trim(),
      },
    });

    return updatedCharge;
  }
}

export const paymentsService = new PaymentsService();

