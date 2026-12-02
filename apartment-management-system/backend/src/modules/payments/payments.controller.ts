import { Request, Response, Router } from 'express';
import { paymentsService } from './payments.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role } from '@prisma/client';
import {
  processPaymentSchema,
  createChargeSchema,
  generateBulkChargesSchema,
  scanOverdueChargesSchema,
  waiveChargeSchema,
} from './payments.validation';
import { resolveAdminBuildingId } from '../../utils/tenantScope';

const router = Router();

// Resident: Get my flat's charges, pending dues, and payment history
router.get(
  '/my-charges',
  authenticateJwt,
  requireRoles([Role.RESIDENT]),
  async (req: Request, res: Response) => {
    try {
      const result = await paymentsService.getResidentCharges(req.user!.userId);
      return successResponse(res, result, 'Charges retrieved successfully');
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Resident: Process simulated payment for a charge
router.post(
  '/pay',
  authenticateJwt,
  requireRoles([Role.RESIDENT]),
  validateRequest({ body: processPaymentSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await paymentsService.processPayment(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Payment processed successfully', 201);
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Admin: Create new single charge
router.post(
  '/charges',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: createChargeSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await paymentsService.createCharge(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Charge generated successfully', 201);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// ----------------------------------------------------
// FINANCIAL & BILLING MANAGEMENT ENDPOINTS (Phase 12)
// ----------------------------------------------------

// Admin: Bulk generate society maintenance charges across flats
router.post(
  '/admin/bulk-generate',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: generateBulkChargesSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await paymentsService.generateBulkCharges(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(
        res,
        result,
        `Generated ${result.count} society charges successfully`,
        201
      );
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Scan overdue charges and optionally apply late fees
router.post(
  '/admin/scan-overdue',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: scanOverdueChargesSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await paymentsService.scanOverdueCharges(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(
        res,
        result,
        `Scanned ${result.scannedOverdueCount} overdue charges; generated ${result.lateFeesCount} late fee penalties`
      );
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Society Financial Ledger & Analytics Overview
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

      const result = await paymentsService.getAdminFinancialOverview(
        req.user!.userId,
        buildingId,
        {
          status: typeof req.query.status === 'string' ? req.query.status : undefined,
          type: typeof req.query.type === 'string' ? req.query.type : undefined,
          searchQuery:
            typeof req.query.searchQuery === 'string'
              ? req.query.searchQuery
              : undefined,
        }
      );
      return successResponse(
        res,
        result,
        'Admin financial overview retrieved successfully'
      );
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Waive or cancel a charge
router.patch(
  '/admin/charges/:id/waive',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: waiveChargeSchema }),
  async (req: Request, res: Response) => {
    try {
      const chargeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await paymentsService.waiveCharge(
        req.user!.userId,
        chargeId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Charge waived successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export const paymentsRouter = router;

