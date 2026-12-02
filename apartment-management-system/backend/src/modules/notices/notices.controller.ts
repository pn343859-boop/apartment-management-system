import { Router, Request, Response } from 'express';
import { noticesService } from './notices.service';
import {
  createNoticeSchema,
  updateNoticeSchema,
  NoticeFilters,
} from './notices.validation';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { NoticeAudience, NoticeCategory, NoticePriority, Role } from '@prisma/client';

const router = Router();

// Admin: Publish new announcement or emergency broadcast
router.post(
  '/',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: createNoticeSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await noticesService.createNotice(
        req.user!,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Notice published successfully', 201);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// All authenticated users: List notices filtered by role and audience permissions
router.get(
  '/',
  authenticateJwt,
  async (req: Request, res: Response) => {
    try {
      const {
        buildingId,
        audience,
        category,
        priority,
        isEmergency,
        isPinned,
        activeOnly,
        search,
      } = req.query;

      const filters: NoticeFilters = {};
      if (buildingId) filters.buildingId = buildingId as string;
      if (audience && Object.values(NoticeAudience).includes(audience as NoticeAudience)) {
        filters.audience = audience as NoticeAudience;
      }
      if (category && Object.values(NoticeCategory).includes(category as NoticeCategory)) {
        filters.category = category as NoticeCategory;
      }
      if (priority && Object.values(NoticePriority).includes(priority as NoticePriority)) {
        filters.priority = priority as NoticePriority;
      }
      if (isEmergency !== undefined) {
        filters.isEmergency = isEmergency === 'true' || isEmergency === '1';
      }
      if (isPinned !== undefined) {
        filters.isPinned = isPinned === 'true' || isPinned === '1';
      }
      if (activeOnly !== undefined) {
        filters.activeOnly = activeOnly !== 'false' && activeOnly !== '0';
      }
      if (search) {
        filters.search = search as string;
      }

      const result = await noticesService.listNotices(req.user!, filters);
      return successResponse(res, result, 'Notices retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// All authenticated users: Check active emergency broadcast for banner
router.get(
  '/emergency',
  authenticateJwt,
  async (req: Request, res: Response) => {
    try {
      const buildingId = req.query.buildingId as string | undefined;
      const result = await noticesService.getActiveEmergencyBroadcast(req.user!, buildingId);
      return successResponse(res, result, 'Emergency broadcast checked successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Community notice statistics and readership analytics
router.get(
  '/stats',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const buildingId = req.query.buildingId as string | undefined;
      const result = await noticesService.getNoticesStats(req.user!, buildingId);
      return successResponse(res, result, 'Notice statistics retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// All authenticated users: Get notice details by ID
router.get(
  '/:id',
  authenticateJwt,
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await noticesService.getNoticeById(req.user!, id);
      return successResponse(res, result, 'Notice details retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.message.includes('Access denied') ? 403 : 404
      );
    }
  }
);

// Authenticated user: Acknowledge notice / mark as read
router.post(
  '/:id/acknowledge',
  authenticateJwt,
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await noticesService.acknowledgeNotice(req.user!, id);
      return successResponse(res, result, 'Notice acknowledged successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.message.includes('Access denied') ? 403 : 400
      );
    }
  }
);

// Admin: Update notice details
router.patch(
  '/:id',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: updateNoticeSchema }),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await noticesService.updateNotice(
        req.user!,
        id,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Notice updated successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Delete notice
router.delete(
  '/:id',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await noticesService.deleteNotice(
        req.user!,
        id,
        req.ip
      );
      return successResponse(res, result, 'Notice deleted successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export { router as noticesRouter };
