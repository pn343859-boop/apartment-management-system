import { Prisma, FacilityType, BookingStatus, NotificationType, Role } from '@prisma/client';
import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { BookingFilters } from './bookings.validation';
import {
  assertAdminOwnsBuilding,
  assertBuildingAccess,
  getBuildingAdminIds,
} from '../../utils/tenantScope';
import { AuthUserPayload } from '../../@types/express';

export class HttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, HttpError.prototype);
  }
}

async function createNotification(
  userId: string,
  type: NotificationType,
  title: string,
  message: string,
  metadata?: any
) {
  try {
    await prisma.notification.create({
      data: {
        userId,
        type,
        title,
        message,
        metadata: metadata ? JSON.parse(JSON.stringify(metadata)) : undefined,
      },
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}

export class BookingsService {
  /**
   * 1. Create a new Amenity / Facility (Admin only)
   */
  async createFacility(adminUserId: string, buildingId: string, data: any, ipAddress?: string) {
    const building = await prisma.building.findUnique({ where: { id: buildingId } });
    if (!building) {
      throw new HttpError(404, 'Building not found');
    }

    const facility = await prisma.facility.create({
      data: {
        buildingId,
        name: data.name.trim(),
        type: data.type,
        description: data.description?.trim() || null,
        capacity: data.capacity,
        bookingFee: new Prisma.Decimal(data.bookingFee || 0),
        depositAmount: new Prisma.Decimal(data.depositAmount || 0),
        opensAt: data.opensAt || '06:00',
        closesAt: data.closesAt || '22:00',
        slotDurationMinutes: data.slotDurationMinutes || 60,
        maxAdvanceDays: data.maxAdvanceDays || 30,
        requiresApproval: data.requiresApproval ?? false,
        isActive: true,
        rules: data.rules?.trim() || null,
        imageUrl: data.imageUrl?.trim() || null,
      },
    });

    await recordAuditLog({
      userId: adminUserId,
      action: 'CREATE_FACILITY',
      resource: 'Facility',
      resourceId: facility.id,
      metadata: {
        name: facility.name,
        type: facility.type,
        buildingId,
        bookingFee: Number(facility.bookingFee),
        requiresApproval: facility.requiresApproval,
      },
      ipAddress,
    });

    return {
      ...facility,
      bookingFee: Number(facility.bookingFee),
      depositAmount: Number(facility.depositAmount),
    };
  }

  /**
   * 2. List all facilities for a building
   */
  async getFacilities(buildingId: string, includeInactive = false) {
    const whereClause: Prisma.FacilityWhereInput = { buildingId };
    if (!includeInactive) {
      whereClause.isActive = true;
    }

    const facilities = await prisma.facility.findMany({
      where: whereClause,
      include: {
        _count: {
          select: {
            bookings: {
              where: {
                status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_APPROVAL] },
                startTime: { gte: new Date() },
              },
            },
          },
        },
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return facilities.map((f) => ({
      ...f,
      bookingFee: Number(f.bookingFee),
      depositAmount: Number(f.depositAmount),
      activeBookingsCount: f._count.bookings,
    }));
  }

  /**
   * 3. Get single facility by ID
   */
  async getFacilityById(facilityId: string, user?: AuthUserPayload) {
    const facility = await prisma.facility.findUnique({
      where: { id: facilityId },
      include: {
        building: { select: { id: true, name: true, code: true } },
      },
    });

    if (!facility) {
      throw new HttpError(404, 'Facility not found');
    }

    if (user) {
      await assertBuildingAccess(user, facility.buildingId);
    }

    return {
      ...facility,
      bookingFee: Number(facility.bookingFee),
      depositAmount: Number(facility.depositAmount),
    };
  }

  /**
   * 4. Update an existing facility (Admin only)
   */
  async updateFacility(adminUserId: string, facilityId: string, data: any, ipAddress?: string) {
    const facility = await prisma.facility.findUnique({ where: { id: facilityId } });
    if (!facility) {
      throw new HttpError(404, 'Facility not found');
    }
    await assertAdminOwnsBuilding(adminUserId, facility.buildingId);

    const updateData: Prisma.FacilityUpdateInput = {};
    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.type !== undefined) updateData.type = data.type;
    if (data.description !== undefined) updateData.description = data.description?.trim() || null;
    if (data.capacity !== undefined) updateData.capacity = data.capacity;
    if (data.bookingFee !== undefined) updateData.bookingFee = new Prisma.Decimal(data.bookingFee);
    if (data.depositAmount !== undefined) updateData.depositAmount = new Prisma.Decimal(data.depositAmount);
    if (data.opensAt !== undefined) updateData.opensAt = data.opensAt;
    if (data.closesAt !== undefined) updateData.closesAt = data.closesAt;
    if (data.slotDurationMinutes !== undefined) updateData.slotDurationMinutes = data.slotDurationMinutes;
    if (data.maxAdvanceDays !== undefined) updateData.maxAdvanceDays = data.maxAdvanceDays;
    if (data.requiresApproval !== undefined) updateData.requiresApproval = data.requiresApproval;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;
    if (data.rules !== undefined) updateData.rules = data.rules?.trim() || null;
    if (data.imageUrl !== undefined) updateData.imageUrl = data.imageUrl?.trim() || null;

    const updated = await prisma.facility.update({
      where: { id: facilityId },
      data: updateData,
    });

    await recordAuditLog({
      userId: adminUserId,
      action: 'UPDATE_FACILITY',
      resource: 'Facility',
      resourceId: facilityId,
      metadata: data,
      ipAddress,
    });

    return {
      ...updated,
      bookingFee: Number(updated.bookingFee),
      depositAmount: Number(updated.depositAmount),
    };
  }

  /**
   * 5. Delete or Deactivate a facility (Admin only)
   */
  async deleteFacility(adminUserId: string, facilityId: string, ipAddress?: string) {
    const facility = await prisma.facility.findUnique({
      where: { id: facilityId },
      include: {
        bookings: {
          where: {
            status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_APPROVAL] },
            startTime: { gte: new Date() },
          },
        },
      },
    });

    if (!facility) {
      throw new HttpError(404, 'Facility not found');
    }
    await assertAdminOwnsBuilding(adminUserId, facility.buildingId);

    if (facility.bookings.length > 0) {
      throw new HttpError(
        400,
        `Cannot delete facility with ${facility.bookings.length} upcoming active reservations. Cancel bookings first or deactivate the facility.`
      );
    }

    await prisma.facility.delete({ where: { id: facilityId } });

    await recordAuditLog({
      userId: adminUserId,
      action: 'DELETE_FACILITY',
      resource: 'Facility',
      resourceId: facilityId,
      metadata: {
        name: facility.name,
        type: facility.type,
      },
      ipAddress,
    });

    return { success: true, message: `Facility "${facility.name}" successfully deleted.` };
  }

  /**
   * 6. Create Booking (Resident only)
   * Enforces:
   *  - Active facility status
   *  - Capacity restrictions
   *  - Advance days restriction
   *  - Strict Slot Collision Avoidance (overlapping confirmed/pending bookings)
   *  - Approval requirement vs Instant confirmation
   */
  async createBooking(
    userId: string,
    data: {
      facilityId: string;
      startTime: string;
      endTime: string;
      guestsCount?: number;
      purpose?: string;
      specialRequests?: string;
    },
    ipAddress?: string
  ) {
    // 1. Verify resident profile
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        residentProfile: { include: { flat: true } },
      },
    });

    if (!user || user.role !== Role.RESIDENT || !user.residentProfile) {
      throw new HttpError(403, 'Only registered residents can reserve community facilities');
    }

    const { flat } = user.residentProfile;
    const buildingId = flat.buildingId;

    // 2. Verify facility
    const facility = await prisma.facility.findUnique({
      where: { id: data.facilityId },
    });

    if (!facility || !facility.isActive) {
      throw new HttpError(404, 'Facility not found or currently unavailable for booking');
    }

    if (facility.buildingId !== buildingId) {
      throw new HttpError(403, 'You can only book amenities located within your registered building community');
    }

    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    const now = new Date();

    // 3. Time validation
    if (startTime.getTime() < now.getTime() - 5 * 60 * 1000) {
      throw new HttpError(400, 'Booking start time cannot be in the past');
    }

    if (startTime.getTime() >= endTime.getTime()) {
      throw new HttpError(400, 'End time must be after start time');
    }

    // 4. Max advance days check
    const maxBookingDate = new Date(now.getTime() + facility.maxAdvanceDays * 24 * 60 * 60 * 1000);
    if (startTime.getTime() > maxBookingDate.getTime()) {
      throw new HttpError(
        400,
        `Reservations for ${facility.name} can only be made up to ${facility.maxAdvanceDays} days in advance`
      );
    }

    // 5. Capacity validation
    const guestsCount = data.guestsCount || 1;
    if (guestsCount > facility.capacity) {
      throw new HttpError(
        400,
        `Guest count (${guestsCount}) exceeds the maximum capacity of ${facility.capacity} for ${facility.name}`
      );
    }

    // 6. Strict Slot Collision Detection
    // Overlapping condition: existing.startTime < requested.endTime && existing.endTime > requested.startTime
    const overlapping = await prisma.booking.findFirst({
      where: {
        facilityId: facility.id,
        status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_APPROVAL] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
      include: {
        flat: { select: { flatNumber: true } },
      },
    });

    if (overlapping) {
      const slotStart = overlapping.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const slotEnd = overlapping.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      throw new HttpError(
        409,
        `Slot Collision: ${facility.name} is already reserved for an overlapping time window (${slotStart} - ${slotEnd}). Please select an alternate slot.`
      );
    }

    // 7. Calculate Pricing
    const durationHours = Math.max(1, (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60));
    const slotDurationHours = (facility.slotDurationMinutes || 60) / 60;
    const numSlots = Math.max(1, Math.round(durationHours / slotDurationHours));
    const totalFee = Number(facility.bookingFee) * numSlots;
    const depositAmount = Number(facility.depositAmount);

    // 8. Determine initial status
    const initialStatus = facility.requiresApproval
      ? BookingStatus.PENDING_APPROVAL
      : BookingStatus.CONFIRMED;

    // 9. Persist booking
    const booking = await prisma.booking.create({
      data: {
        facilityId: facility.id,
        userId,
        flatId: flat.id,
        buildingId,
        startTime,
        endTime,
        guestsCount,
        purpose: data.purpose?.trim() || null,
        specialRequests: data.specialRequests?.trim() || null,
        totalFee: new Prisma.Decimal(totalFee),
        depositAmount: new Prisma.Decimal(depositAmount),
        status: initialStatus,
        approvedAt: initialStatus === BookingStatus.CONFIRMED ? new Date() : null,
      },
      include: {
        facility: true,
        flat: { select: { id: true, flatNumber: true, block: true } },
        user: { select: { id: true, name: true, email: true, phone: true } },
      },
    });

    // 10. Notifications & Audit
    if (initialStatus === BookingStatus.PENDING_APPROVAL) {
      // Alert Admins responsible for this building only
      const adminIds = await getBuildingAdminIds(buildingId);

      for (const adminUserId of adminIds) {
        await createNotification(
          adminUserId,
          NotificationType.BOOKING_REQUEST,
          'NEW AMENITY BOOKING REQUEST',
          `Unit ${flat.flatNumber} (${user.name}) requested booking for ${facility.name} on ${startTime.toLocaleDateString()}. Admin approval required.`,
          { bookingId: booking.id, facilityId: facility.id, flatId: flat.id }
        );
      }
    } else {
      // Instant Confirmation notification to resident
      await createNotification(
        userId,
        NotificationType.BOOKING_CONFIRMED,
        'AMENITY BOOKING CONFIRMED',
        `Your booking for ${facility.name} on ${startTime.toLocaleDateString()} (${startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}) has been confirmed!`,
        { bookingId: booking.id, facilityId: facility.id }
      );
    }

    await recordAuditLog({
      userId,
      action: 'CREATE_BOOKING',
      resource: 'Booking',
      resourceId: booking.id,
      metadata: {
        facilityName: facility.name,
        flatNumber: flat.flatNumber,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        status: initialStatus,
        totalFee,
      },
      ipAddress,
    });

    return {
      ...booking,
      totalFee: Number(booking.totalFee),
      depositAmount: Number(booking.depositAmount),
    };
  }

  /**
   * 7. Review Booking Request (Admin only: Approve or Reject)
   */
  async reviewBooking(
    adminUserId: string,
    bookingId: string,
    action: 'APPROVE' | 'REJECT',
    rejectionReason?: string,
    ipAddress?: string
  ) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        facility: true,
        user: { select: { id: true, name: true, email: true } },
        flat: { select: { id: true, flatNumber: true } },
      },
    });

    if (!booking) {
      throw new HttpError(404, 'Booking request not found');
    }

    await assertAdminOwnsBuilding(adminUserId, booking.buildingId);

    if (booking.status !== BookingStatus.PENDING_APPROVAL) {
      throw new HttpError(400, `Cannot review booking with current status "${booking.status}"`);
    }

    if (action === 'APPROVE') {
      // Re-verify no collision occurred
      const overlapping = await prisma.booking.findFirst({
        where: {
          id: { not: booking.id },
          facilityId: booking.facilityId,
          status: BookingStatus.CONFIRMED,
          startTime: { lt: booking.endTime },
          endTime: { gt: booking.startTime },
        },
      });

      if (overlapping) {
        throw new HttpError(
          409,
          'Collision Conflict: Another confirmed booking already occupies this time slot'
        );
      }

      const updated = await prisma.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CONFIRMED,
          approvedById: adminUserId,
          approvedAt: new Date(),
        },
        include: {
          facility: true,
          flat: true,
          user: { select: { id: true, name: true, email: true } },
        },
      });

      await createNotification(
        booking.userId,
        NotificationType.BOOKING_CONFIRMED,
        'AMENITY BOOKING APPROVED',
        `Great news! Society management has approved your booking for ${booking.facility.name} on ${booking.startTime.toLocaleDateString()}.`,
        { bookingId: booking.id, facilityId: booking.facilityId }
      );

      await recordAuditLog({
        userId: adminUserId,
        action: 'APPROVE_BOOKING',
        resource: 'Booking',
        resourceId: bookingId,
        metadata: {
          facilityName: booking.facility.name,
          flatNumber: booking.flat.flatNumber,
        },
        ipAddress,
      });

      return {
        ...updated,
        totalFee: Number(updated.totalFee),
        depositAmount: Number(updated.depositAmount),
      };
    } else {
      // REJECT action
      const reason = rejectionReason?.trim() || 'Schedule conflict or maintenance';
      const updated = await prisma.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.REJECTED,
          rejectionReason: reason,
          approvedById: adminUserId,
          approvedAt: new Date(),
        },
        include: {
          facility: true,
          flat: true,
          user: { select: { id: true, name: true, email: true } },
        },
      });

      await createNotification(
        booking.userId,
        NotificationType.BOOKING_REJECTED,
        'AMENITY BOOKING NOT APPROVED',
        `Your booking request for ${booking.facility.name} on ${booking.startTime.toLocaleDateString()} was not approved. Reason: ${reason}`,
        { bookingId: booking.id, facilityId: booking.facilityId, reason }
      );

      await recordAuditLog({
        userId: adminUserId,
        action: 'REJECT_BOOKING',
        resource: 'Booking',
        resourceId: bookingId,
        metadata: {
          facilityName: booking.facility.name,
          flatNumber: booking.flat.flatNumber,
          reason,
        },
        ipAddress,
      });

      return {
        ...updated,
        totalFee: Number(updated.totalFee),
        depositAmount: Number(updated.depositAmount),
      };
    }
  }

  /**
   * 8. Cancel Booking (Resident can cancel own; Admin can cancel any)
   */
  async cancelBooking(
    userId: string,
    userRole: Role,
    bookingId: string,
    cancellationReason?: string,
    ipAddress?: string
  ) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        facility: true,
        user: { select: { id: true, name: true, email: true } },
        flat: { select: { id: true, flatNumber: true } },
      },
    });

    if (!booking) {
      throw new HttpError(404, 'Booking not found');
    }

    if (userRole === Role.ADMIN) {
      await assertAdminOwnsBuilding(userId, booking.buildingId);
    }

    if (userRole === Role.RESIDENT && booking.userId !== userId) {
      throw new HttpError(403, 'You are not authorized to cancel another resident\'s booking');
    }

    if (booking.status === BookingStatus.CANCELLED || booking.status === BookingStatus.REJECTED) {
      throw new HttpError(400, 'This booking has already been cancelled or rejected');
    }

    const reason = cancellationReason?.trim() || (userRole === Role.ADMIN ? 'Cancelled by administration' : 'Cancelled by resident');

    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.CANCELLED,
        cancellationReason: reason,
        cancelledAt: new Date(),
      },
      include: {
        facility: true,
        flat: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });

    // If cancelled by admin, notify the resident
    if (userRole === Role.ADMIN && booking.userId !== userId) {
      await createNotification(
        booking.userId,
        NotificationType.BOOKING_CANCELLED,
        'AMENITY BOOKING CANCELLED',
        `Your reservation for ${booking.facility.name} on ${booking.startTime.toLocaleDateString()} was cancelled by society administration. Note: ${reason}`,
        { bookingId: booking.id, facilityId: booking.facilityId, reason }
      );
    }

    await recordAuditLog({
      userId,
      action: 'CANCEL_BOOKING',
      resource: 'Booking',
      resourceId: bookingId,
      metadata: {
        facilityName: booking.facility.name,
        flatNumber: booking.flat.flatNumber,
        cancelledByRole: userRole,
        reason,
      },
      ipAddress,
    });

    return {
      ...updated,
      totalFee: Number(updated.totalFee),
      depositAmount: Number(updated.depositAmount),
    };
  }

  /**
   * 9. Admin Bookings Ledger & KPI Analytics
   */
  async getAdminBookings(buildingId: string, filters: BookingFilters) {
    const whereClause: Prisma.BookingWhereInput = { buildingId };

    if (filters.facilityId) {
      whereClause.facilityId = filters.facilityId;
    }
    if (filters.status) {
      whereClause.status = filters.status;
    }
    if (filters.date) {
      const startOfDay = new Date(`${filters.date}T00:00:00.000Z`);
      const endOfDay = new Date(`${filters.date}T23:59:59.999Z`);
      whereClause.startTime = { gte: startOfDay, lte: endOfDay };
    }

    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 50));
    const skip = (page - 1) * limit;

    const [total, bookings, allBuildingBookings, facilitiesCount] = await Promise.all([
      prisma.booking.count({ where: whereClause }),
      prisma.booking.findMany({
        where: whereClause,
        include: {
          facility: true,
          flat: { select: { id: true, flatNumber: true, block: true } },
          user: { select: { id: true, name: true, email: true, phone: true } },
          approvedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: [{ startTime: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.booking.findMany({
        where: { buildingId },
        select: { status: true, totalFee: true },
      }),
      prisma.facility.count({ where: { buildingId, isActive: true } }),
    ]);

    // KPI Calculations
    const pendingApprovalCount = allBuildingBookings.filter((b) => b.status === BookingStatus.PENDING_APPROVAL).length;
    const confirmedCount = allBuildingBookings.filter((b) => b.status === BookingStatus.CONFIRMED).length;
    const totalRevenue = allBuildingBookings
      .filter((b) => b.status === BookingStatus.CONFIRMED)
      .reduce((acc, curr) => acc + Number(curr.totalFee), 0);

    return {
      metrics: {
        totalFacilities: facilitiesCount,
        totalBookings: allBuildingBookings.length,
        pendingApprovalCount,
        confirmedCount,
        totalRevenue,
      },
      bookings: bookings.map((b) => ({
        ...b,
        totalFee: Number(b.totalFee),
        depositAmount: Number(b.depositAmount),
        facility: {
          ...b.facility,
          bookingFee: Number(b.facility.bookingFee),
          depositAmount: Number(b.facility.depositAmount),
        },
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 10. Resident's Bookings
   */
  async getResidentBookings(userId: string) {
    const bookings = await prisma.booking.findMany({
      where: { userId },
      include: {
        facility: true,
        flat: { select: { id: true, flatNumber: true } },
        approvedBy: { select: { id: true, name: true } },
      },
      orderBy: { startTime: 'desc' },
    });

    return bookings.map((b) => ({
      ...b,
      totalFee: Number(b.totalFee),
      depositAmount: Number(b.depositAmount),
      facility: {
        ...b.facility,
        bookingFee: Number(b.facility.bookingFee),
        depositAmount: Number(b.facility.depositAmount),
      },
    }));
  }

  /**
   * 11. Security Gatekeeper & Front Desk: Today's Confirmed Facility Events
   */
  async getTodayEvents(buildingId: string) {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const bookings = await prisma.booking.findMany({
      where: {
        buildingId,
        status: BookingStatus.CONFIRMED,
        startTime: { lte: endOfDay },
        endTime: { gte: startOfDay },
      },
      include: {
        facility: true,
        flat: { select: { id: true, flatNumber: true, block: true } },
        user: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { startTime: 'asc' },
    });

    return bookings.map((b) => ({
      id: b.id,
      facilityName: b.facility.name,
      facilityType: b.facility.type,
      flatNumber: b.flat.flatNumber,
      residentName: b.user.name,
      residentPhone: b.user.phone,
      guestsCount: b.guestsCount,
      purpose: b.purpose || 'Community Activity',
      startTime: b.startTime,
      endTime: b.endTime,
    }));
  }

  /**
   * 12. Slot Availability Checker for a given facility and date
   */
  async getAvailability(facilityId: string, dateStr: string, user?: AuthUserPayload) {
    const facility = await prisma.facility.findUnique({
      where: { id: facilityId },
    });

    if (!facility) {
      throw new HttpError(404, 'Facility not found');
    }

    if (user) {
      await assertBuildingAccess(user, facility.buildingId);
    }

    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const reservedSlots = await prisma.booking.findMany({
      where: {
        facilityId,
        status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_APPROVAL] },
        startTime: { lt: endOfDay },
        endTime: { gt: startOfDay },
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        status: true,
        purpose: true,
      },
      orderBy: { startTime: 'asc' },
    });

    return {
      facility: {
        id: facility.id,
        name: facility.name,
        opensAt: facility.opensAt,
        closesAt: facility.closesAt,
        slotDurationMinutes: facility.slotDurationMinutes,
        capacity: facility.capacity,
        bookingFee: Number(facility.bookingFee),
        requiresApproval: facility.requiresApproval,
      },
      date: dateStr,
      reservedSlots,
    };
  }
}

export const bookingsService = new BookingsService();
