import { Request, Response, Router } from 'express';
import { buildingsService } from './buildings.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role } from '@prisma/client';
import { createBuildingSchema, updateBuildingSchema } from './buildings.validation';

const router = Router();

// List buildings accessible to user (Admin gets all, others get assigned)
router.get('/', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const result = await buildingsService.listBuildings(req.user!);
    return successResponse(res, result, 'Buildings retrieved successfully');
  } catch (error: any) {
    return errorResponse(res, error.message);
  }
});

// Get building summary and metrics by ID
router.get('/:id', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await buildingsService.getBuildingById(id, req.user!);
    return successResponse(res, result, 'Building details retrieved successfully');
  } catch (error: any) {
    return errorResponse(
      res,
      error.message,
      error.message.includes('Access denied') ? 403 : 404
    );
  }
});

// Get building dashboard analytics aggregations
router.get('/:id/dashboard', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await buildingsService.getBuildingDashboard(id, req.user!);
    return successResponse(res, result, 'Building dashboard retrieved successfully');
  } catch (error: any) {
    return errorResponse(
      res,
      error.message,
      error.message.includes('Access denied') ? 403 : 404
    );
  }
});

// Create new building (Admin only)
router.post(
  '/',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: createBuildingSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await buildingsService.createBuilding(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Building created successfully', 201);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Update building details (Admin only)
router.put(
  '/:id',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: updateBuildingSchema }),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await buildingsService.updateBuilding(
        req.user!.userId,
        id,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Building updated successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export const buildingsRouter = router;
