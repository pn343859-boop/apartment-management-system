import { Request, Response, Router } from 'express';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role } from '@prisma/client';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { attendanceService } from './attendance.service';
import { staffService } from './staff.service';
import { leaveService } from './leave.service';
import { applyLeaveSchema, reviewLeaveSchema } from './leave.validation';
import { resolveAdminBuildingId } from '../../utils/tenantScope';

const router = Router();

// Staff/Security: Get today's attendance status & monthly performance
router.get(
  '/today',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.SECURITY]),
  async (req: Request, res: Response) => {
    try {
      const result = await attendanceService.getMyAttendanceToday(req.user!.userId);
      return successResponse(res, result, "Today's attendance retrieved successfully");
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Staff/Security: Shift Check-in
router.post(
  '/check-in',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.SECURITY]),
  async (req: Request, res: Response) => {
    try {
      const result = await attendanceService.checkIn(
        req.user!.userId,
        req.body.notes,
        req.ip
      );
      return successResponse(res, result, 'Checked in successfully for shift', 201);
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Staff/Security: Shift Check-out
router.post(
  '/check-out',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.SECURITY]),
  async (req: Request, res: Response) => {
    try {
      const result = await attendanceService.checkOut(
        req.user!.userId,
        req.body.notes,
        req.ip
      );
      return successResponse(res, result, 'Checked out successfully for shift');
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Staff/Security: Monthly Attendance History
router.get(
  '/history',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.SECURITY]),
  async (req: Request, res: Response) => {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      const result = await attendanceService.getMyAttendanceHistory(
        req.user!.userId,
        month
      );
      return successResponse(res, result, 'Attendance history retrieved successfully');
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Staff: Full Staff Dashboard Overview (Profile, Shift, Attendance, Assigned Tasks, Notices)
router.get(
  '/staff/overview',
  authenticateJwt,
  requireRoles([Role.STAFF]),
  async (req: Request, res: Response) => {
    try {
      const result = await staffService.getStaffOverview(req.user!.userId);
      return successResponse(res, result, 'Staff overview retrieved successfully');
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Staff: Update Assigned Maintenance Task Status
router.put(
  '/staff/tasks/:issueId',
  authenticateJwt,
  requireRoles([Role.STAFF]),
  async (req: Request, res: Response) => {
    try {
      const issueId = Array.isArray(req.params.issueId)
        ? req.params.issueId[0]
        : req.params.issueId;
      const result = await staffService.updateTaskStatus(
        req.user!.userId,
        issueId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Task status updated successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.message.includes('Access denied') ? 403 : 400
      );
    }
  }
);

// ----------------------------------------------------
// LEAVE MANAGEMENT ENDPOINTS (Phase 11)
// ----------------------------------------------------

// Employee (Staff/Security): Apply for leave
router.post(
  '/leaves',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.SECURITY]),
  validateRequest({ body: applyLeaveSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await leaveService.applyLeave(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Leave application submitted successfully', 201);
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Employee (Staff/Security): Get my submitted leave applications
router.get(
  '/leaves/my',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.SECURITY]),
  async (req: Request, res: Response) => {
    try {
      const result = await leaveService.getMyLeaves(req.user!.userId);
      return successResponse(res, result, 'My leave applications retrieved successfully');
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Admin: Get all leave applications in a building
router.get(
  '/leaves/admin',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const buildingId = await resolveAdminBuildingId(
        req.user!,
        typeof req.query.buildingId === 'string' ? req.query.buildingId : undefined
      );

      const status = typeof req.query.status === 'string' ? (req.query.status as any) : undefined;
      const result = await leaveService.getBuildingLeaves(req.user!.userId, buildingId, status);
      return successResponse(res, result, 'Building leave applications retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Review (Approve/Reject) an employee leave application
router.patch(
  '/leaves/:id/review',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: reviewLeaveSchema }),
  async (req: Request, res: Response) => {
    try {
      const leaveId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await leaveService.reviewLeave(
        req.user!.userId,
        leaveId,
        req.body,
        req.ip
      );
      return successResponse(res, result, `Leave application ${req.body.status.toLowerCase()} successfully`);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Get monthly attendance & leave analytics overview for a building
router.get(
  '/admin/overview',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const buildingId = await resolveAdminBuildingId(
        req.user!,
        typeof req.query.buildingId === 'string' ? req.query.buildingId : undefined
      );

      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      const result = await leaveService.getAdminAttendanceOverview(
        req.user!.userId,
        buildingId,
        month
      );
      return successResponse(res, result, 'Admin attendance overview retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export const attendanceRouter = router;
