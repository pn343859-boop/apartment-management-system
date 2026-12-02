import { Router, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import {
  createFacilitySchema,
  updateFacilitySchema,
  createBookingSchema,
  reviewBookingSchema,
  cancelBookingSchema,
} from './bookings.validation';
import { bookingsService } from './bookings.service';
import { assertBuildingAccess, resolveAdminBuildingId } from '../../utils/tenantScope';

const router = Router();

// All routes require authentication
router.use(authenticateJwt);

/**
 * POST /api/bookings/facilities
 * Admin creates a new Amenity / Facility
 */
router.post(
  '/facilities',
  requireRoles([Role.ADMIN]),
  validateRequest({ body: createFacilitySchema }),
  async (req: Request, res: Response) => {
    try {
      const adminUserId = req.user!.userId;
      const buildingId = await resolveAdminBuildingId(
        req.user!,
        req.body.buildingId as string | undefined
      );

      const facility = await bookingsService.createFacility(
        adminUserId,
        buildingId,
        req.body,
        req.ip
      );
      return successResponse(res, facility, `Facility "${facility.name}" created successfully.`, 201);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * GET /api/bookings/facilities
 * List all amenities for the building
 */
router.get(
  '/facilities',
  async (req: Request, res: Response) => {
    try {
      const buildingId =
        req.user!.role === Role.ADMIN
          ? await resolveAdminBuildingId(req.user!, req.query.buildingId as string | undefined)
          : (req.query.buildingId as string) || req.user!.buildingId;

      if (!buildingId) {
        return errorResponse(res, 'Building ID is required', 400);
      }

      if (req.user!.role !== Role.ADMIN) {
        await assertBuildingAccess(req.user!, buildingId);
      }

      const includeInactive = req.user!.role === Role.ADMIN && req.query.includeInactive === 'true';
      const facilities = await bookingsService.getFacilities(buildingId, includeInactive);

      return successResponse(res, facilities);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * GET /api/bookings/facilities/:id
 * Retrieve single facility
 */
router.get(
  '/facilities/:id',
  async (req: Request, res: Response) => {
    try {
      const facilityId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const facility = await bookingsService.getFacilityById(facilityId, req.user!);
      return successResponse(res, facility);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 404);
    }
  }
);

/**
 * PATCH /api/bookings/facilities/:id
 * Admin updates facility details or status
 */
router.patch(
  '/facilities/:id',
  requireRoles([Role.ADMIN]),
  validateRequest({ body: updateFacilitySchema }),
  async (req: Request, res: Response) => {
    try {
      const facilityId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const facility = await bookingsService.updateFacility(
        req.user!.userId,
        facilityId,
        req.body,
        req.ip
      );
      return successResponse(res, facility, 'Facility updated successfully');
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * DELETE /api/bookings/facilities/:id
 * Admin deletes a facility
 */
router.delete(
  '/facilities/:id',
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const facilityId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await bookingsService.deleteFacility(req.user!.userId, facilityId, req.ip);
      return successResponse(res, result);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * POST /api/bookings
 * Resident creates a booking
 */
router.post(
  '/',
  requireRoles([Role.RESIDENT]),
  validateRequest({ body: createBookingSchema }),
  async (req: Request, res: Response) => {
    try {
      const booking = await bookingsService.createBooking(req.user!.userId, req.body, req.ip);
      const isPending = booking.status === 'PENDING_APPROVAL';

      return successResponse(
        res,
        booking,
        isPending
          ? 'Booking request submitted. Awaiting society administrator approval.'
          : 'Booking successfully confirmed!',
        201
      );
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * GET /api/bookings/admin
 * Admin retrieves all bookings & KPI metrics
 */
router.get(
  '/admin',
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const buildingId = await resolveAdminBuildingId(
        req.user!,
        req.query.buildingId as string | undefined
      );

      const filters = {
        facilityId: req.query.facilityId as string | undefined,
        status: req.query.status as any,
        date: req.query.date as string | undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 50,
      };

      const result = await bookingsService.getAdminBookings(buildingId, filters);
      return successResponse(res, result);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * GET /api/bookings/my
 * Resident retrieves their own bookings
 */
router.get(
  '/my',
  requireRoles([Role.RESIDENT]),
  async (req: Request, res: Response) => {
    try {
      const bookings = await bookingsService.getResidentBookings(req.user!.userId);
      return successResponse(res, bookings);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * GET /api/bookings/today-events
 * Security officers and management retrieve today's confirmed events
 */
router.get(
  '/today-events',
  requireRoles([Role.ADMIN, Role.SECURITY, Role.STAFF]),
  async (req: Request, res: Response) => {
    try {
      const buildingId =
        req.user!.role === Role.ADMIN
          ? await resolveAdminBuildingId(req.user!, req.query.buildingId as string | undefined)
          : (req.query.buildingId as string) || req.user!.buildingId;

      if (!buildingId) {
        return errorResponse(res, 'Building ID is required', 400);
      }

      if (req.user!.role !== Role.ADMIN) {
        await assertBuildingAccess(req.user!, buildingId);
      }

      const events = await bookingsService.getTodayEvents(buildingId);
      return successResponse(res, events);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * GET /api/bookings/availability/:facilityId
 * Get reserved slots for a facility on a specific date
 */
router.get(
  '/availability/:facilityId',
  async (req: Request, res: Response) => {
    try {
      const facilityId = Array.isArray(req.params.facilityId) ? req.params.facilityId[0] : req.params.facilityId;
      const dateStr = (req.query.date as string) || new Date().toISOString().slice(0, 10);

      const availability = await bookingsService.getAvailability(facilityId, dateStr, req.user!);
      return successResponse(res, availability);
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * PATCH /api/bookings/:id/review
 * Admin approves or rejects a booking request
 */
router.patch(
  '/:id/review',
  requireRoles([Role.ADMIN]),
  validateRequest({ body: reviewBookingSchema }),
  async (req: Request, res: Response) => {
    try {
      const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const { action, rejectionReason } = req.body;
      const booking = await bookingsService.reviewBooking(
        req.user!.userId,
        bookingId,
        action,
        rejectionReason,
        req.ip
      );

      return successResponse(
        res,
        booking,
        action === 'APPROVE' ? 'Booking approved successfully' : 'Booking rejected'
      );
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

/**
 * PATCH /api/bookings/:id/cancel
 * Resident or Admin cancels a booking
 */
router.patch(
  '/:id/cancel',
  validateRequest({ body: cancelBookingSchema }),
  async (req: Request, res: Response) => {
    try {
      const bookingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const { cancellationReason } = req.body;
      const booking = await bookingsService.cancelBooking(
        req.user!.userId,
        req.user!.role,
        bookingId,
        cancellationReason,
        req.ip
      );

      return successResponse(
        res,
        booking,
        'Booking cancelled successfully. The time slot is now available.'
      );
    } catch (err: any) {
      return errorResponse(res, err.message, err.statusCode || 400);
    }
  }
);

export const bookingsRouter = router;
