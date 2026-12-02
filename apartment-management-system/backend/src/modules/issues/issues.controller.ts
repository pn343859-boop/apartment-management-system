import { Router, Request, Response } from 'express';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role, IssueCategory, IssuePriority, IssueStatus } from '@prisma/client';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import {
  createIssueSchema,
  assignIssueSchema,
  updateIssueStatusSchema,
  residentFeedbackSchema,
} from './issues.validation';
import { issuesService } from './issues.service';

const router = Router();

// Create new maintenance ticket / complaint
router.post(
  '/',
  authenticateJwt,
  requireRoles([Role.RESIDENT, Role.ADMIN]),
  validateRequest({ body: createIssueSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await issuesService.createIssue(
        req.user!,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Maintenance ticket created successfully', 201);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin SLA & Complaints Statistics
router.get(
  '/stats',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const buildingId = req.query.buildingId as string | undefined;
      const result = await issuesService.getComplaintsStats(req.user!.userId, buildingId);
      return successResponse(res, result, 'Complaints statistics retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// List maintenance issues / work orders with filters
router.get(
  '/',
  authenticateJwt,
  async (req: Request, res: Response) => {
    try {
      const {
        buildingId,
        status,
        category,
        priority,
        assignedToId,
        reporterId,
        search,
      } = req.query;

      const filters: any = {};
      if (buildingId) filters.buildingId = buildingId as string;
      if (status && Object.values(IssueStatus).includes(status as IssueStatus)) {
        filters.status = status as IssueStatus;
      }
      if (category && Object.values(IssueCategory).includes(category as IssueCategory)) {
        filters.category = category as IssueCategory;
      }
      if (priority && Object.values(IssuePriority).includes(priority as IssuePriority)) {
        filters.priority = priority as IssuePriority;
      }
      if (assignedToId) filters.assignedToId = assignedToId as string;
      if (reporterId) filters.reporterId = reporterId as string;
      if (search) filters.search = search as string;

      const result = await issuesService.listIssues(req.user!, filters);
      return successResponse(res, result, 'Issues retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Get single issue details by ID
router.get(
  '/:id',
  authenticateJwt,
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await issuesService.getIssueById(req.user!, id);
      return successResponse(res, result, 'Issue retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.message.includes('Access denied') ? 403 : 404
      );
    }
  }
);

// Admin: Assign technician to issue
router.patch(
  '/:id/assign',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: assignIssueSchema }),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await issuesService.assignIssue(
        req.user!.userId,
        id,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Technician assigned successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Staff or Admin: Update issue status & resolution
router.patch(
  '/:id/status',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.ADMIN]),
  validateRequest({ body: updateIssueStatusSchema }),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await issuesService.updateIssueStatus(
        req.user!,
        id,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Issue status updated successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.message.includes('Access denied') ? 403 : 400
      );
    }
  }
);

// Resident: Submit satisfaction rating & feedback
router.post(
  '/:id/feedback',
  authenticateJwt,
  requireRoles([Role.RESIDENT]),
  validateRequest({ body: residentFeedbackSchema }),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await issuesService.submitResidentFeedback(
        req.user!,
        id,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Feedback submitted successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.message.includes('Access denied') ? 403 : 400
      );
    }
  }
);

export const issuesRouter = router;
