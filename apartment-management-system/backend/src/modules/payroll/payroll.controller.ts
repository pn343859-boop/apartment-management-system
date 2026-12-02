import { Request, Response, Router } from 'express';
import { payrollService } from './payroll.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role } from '@prisma/client';
import {
  generateMonthlyPayrollSchema,
  adjustSalarySchema,
  processSalaryPayoutSchema,
} from './payroll.validation';
import { resolveAdminBuildingId } from '../../utils/tenantScope';

const router = Router();

// Admin: Bulk generate monthly payroll for a building
router.post(
  '/admin/generate',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: generateMonthlyPayrollSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await payrollService.generateMonthlyPayroll(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(
        res,
        result,
        `Monthly payroll generated successfully: ${result.processedCount} salaries drafted`,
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

// Admin: Monthly Payroll Overview and Employee Roster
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

      const month =
        typeof req.query.month === 'string' ? req.query.month : undefined;

      const result = await payrollService.getAdminPayrollOverview(
        req.user!.userId,
        buildingId,
        month
      );
      return successResponse(
        res,
        result,
        'Admin payroll overview retrieved successfully'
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

// Admin: Adjust calculated salary (bonuses or deductions)
router.patch(
  '/admin/salaries/:id/adjust',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: adjustSalarySchema }),
  async (req: Request, res: Response) => {
    try {
      const salaryId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await payrollService.adjustSalary(
        req.user!.userId,
        salaryId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Salary adjusted successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Admin: Process simulated salary payout disbursement
router.post(
  '/admin/salaries/:id/payout',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: processSalaryPayoutSchema }),
  async (req: Request, res: Response) => {
    try {
      const salaryId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await payrollService.processSalaryPayout(
        req.user!.userId,
        salaryId,
        req.body,
        req.ip
      );
      return successResponse(
        res,
        result,
        `Salary payout of Rs. ${result.amount.toLocaleString()} disbursed successfully`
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

// Employee: View my pay slips and salary disbursement records (Staff & Security)
router.get(
  '/my-salaries',
  authenticateJwt,
  requireRoles([Role.STAFF, Role.SECURITY]),
  async (req: Request, res: Response) => {
    try {
      const result = await payrollService.getEmployeeSalaries(req.user!.userId);
      return successResponse(
        res,
        result,
        'Personal pay slips retrieved successfully'
      );
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

export const payrollRouter = router;
