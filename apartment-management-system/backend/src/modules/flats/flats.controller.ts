import { Request, Response, Router } from 'express';
import { flatsService } from './flats.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role } from '@prisma/client';
import { createFlatSchema, updateFlatSchema } from './flats.validation';

const router = Router();

// Resident: Get my flat details and co-residents
router.get(
  '/my-flat',
  authenticateJwt,
  requireRoles([Role.RESIDENT]),
  async (req: Request, res: Response) => {
    try {
      const result = await flatsService.getResidentMyFlat(req.user!.userId);
      return successResponse(res, result, 'Flat details retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Resident: Get complete dashboard overview (dues, packages, notices, complaints)
router.get(
  '/my-overview',
  authenticateJwt,
  requireRoles([Role.RESIDENT]),
  async (req: Request, res: Response) => {
    try {
      const result = await flatsService.getResidentOverview(req.user!.userId);
      return successResponse(res, result, 'Resident overview retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Resident: Report an issue/complaint
router.post(
  '/my-issues',
  authenticateJwt,
  requireRoles([Role.RESIDENT]),
  async (req: Request, res: Response) => {
    try {
      const result = await flatsService.reportResidentIssue(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Issue reported successfully', 201);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// List all flats in a building with occupancy status
router.get('/building/:buildingId', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const buildingId = Array.isArray(req.params.buildingId)
      ? req.params.buildingId[0]
      : req.params.buildingId;
    const result = await flatsService.listFlatsByBuilding(buildingId, req.user!);
    return successResponse(res, result, 'Flats retrieved successfully');
  } catch (error: any) {
    return errorResponse(
      res,
      error.message,
      error.message.includes('Access denied') ? 403 : 400
    );
  }
});

// Get detailed flat information
router.get('/:id', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await flatsService.getFlatById(id, req.user!);
    return successResponse(res, result, 'Flat details retrieved successfully');
  } catch (error: any) {
    return errorResponse(
      res,
      error.message,
      error.message.includes('Access denied') ? 403 : 404
    );
  }
});

// Create new flat in a building (Admin only)
router.post(
  '/',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: createFlatSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await flatsService.createFlat(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Flat created successfully', 201);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Update flat details (Admin only)
router.put(
  '/:id',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: updateFlatSchema }),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await flatsService.updateFlat(
        req.user!.userId,
        id,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Flat updated successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export const flatsRouter = router;
