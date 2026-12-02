import { Request, Response, Router } from 'express';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role } from '@prisma/client';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { deliveriesService } from './deliveries.service';
import { logDeliverySchema } from './deliveries.validation';
import { resolveAdminBuildingId } from '../../utils/tenantScope';

const router = Router();

// Security / Admin: Get pending packages waiting at the gate
router.get(
  '/gate',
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
      const result = await deliveriesService.getGateDeliveries(buildingId);
      return successResponse(res, result, 'Gate deliveries retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Security / Admin: Log parcel / delivery received at the gate
router.post(
  '/',
  authenticateJwt,
  requireRoles([Role.SECURITY, Role.ADMIN]),
  validateRequest({ body: logDeliverySchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await deliveriesService.logDeliveryAtGate(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Delivery logged at gate successfully', 201);
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Security / Admin / Resident: Mark parcel as collected / handed over
router.patch(
  '/:id/collect',
  authenticateJwt,
  requireRoles([Role.SECURITY, Role.ADMIN, Role.RESIDENT]),
  async (req: Request, res: Response) => {
    try {
      const deliveryId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await deliveriesService.markDeliveryCollected(
        req.user!.userId,
        deliveryId,
        req.ip
      );
      return successResponse(res, result, 'Delivery marked as collected successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export const deliveriesRouter = router;
