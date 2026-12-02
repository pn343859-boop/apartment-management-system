import { Request, Response, Router } from 'express';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role } from '@prisma/client';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { visitorsService } from './visitors.service';
import { checkInVisitorSchema } from './visitors.validation';
import { resolveAdminBuildingId } from '../../utils/tenantScope';

const router = Router();

// Security / Admin: Get full security gate overview
router.get(
  '/overview',
  authenticateJwt,
  requireRoles([Role.SECURITY, Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const result = await visitorsService.getSecurityOverview(req.user!.userId);
      return successResponse(res, result, 'Security overview retrieved successfully');
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Security / Admin: Get currently active visitors inside society
router.get(
  '/active',
  authenticateJwt,
  requireRoles([Role.SECURITY, Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const buildingId =
        req.user!.role === Role.ADMIN
          ? await resolveAdminBuildingId(req.user!, req.query.buildingId as string | undefined)
          : req.user!.buildingId;

      if (!buildingId) {
        return errorResponse(res, 'User is not assigned to a building', 400);
      }
      const result = await visitorsService.getActiveVisitors(buildingId);
      return successResponse(res, result, 'Active visitors retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Security / Admin: Log visitor entry at gate
router.post(
  '/',
  authenticateJwt,
  requireRoles([Role.SECURITY, Role.ADMIN]),
  validateRequest({ body: checkInVisitorSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await visitorsService.checkInVisitor(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Visitor check-in logged successfully', 201);
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Security / Admin: Log visitor exit / departure
router.patch(
  '/:id/exit',
  authenticateJwt,
  requireRoles([Role.SECURITY, Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const visitorId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await visitorsService.checkOutVisitor(
        req.user!.userId,
        visitorId,
        req.ip
      );
      return successResponse(res, result, 'Visitor departure logged successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export const visitorsRouter = router;
