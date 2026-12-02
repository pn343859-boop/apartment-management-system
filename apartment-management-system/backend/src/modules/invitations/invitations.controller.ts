import { Request, Response, Router } from 'express';
import { invitationsService } from './invitations.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validateRequest } from '../../middleware/validate.middleware';
import { Role, InvitationStatus } from '@prisma/client';
import { createInvitationSchema, acceptInvitationSchema } from './invitations.validation';

const router = Router();

// Create new invitation passkey (Admin only)
router.post(
  '/',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  validateRequest({ body: createInvitationSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await invitationsService.createInvitation(
        req.user!.userId,
        req.body,
        req.ip
      );
      return successResponse(res, result, 'Invitation passkey generated successfully', 201);
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// List invitations with filters (Admin only)
router.get(
  '/',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const buildingId = req.query.buildingId as string | undefined;
      const status = req.query.status as InvitationStatus | undefined;
      const result = await invitationsService.listInvitations(req.user!, buildingId, status);
      return successResponse(res, result, 'Invitations retrieved successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

// Verify an invitation passkey (Public onboarding)
router.get('/verify/:token', async (req: Request, res: Response) => {
  try {
    const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
    const result = await invitationsService.verifyInvitation(token);
    return successResponse(res, result, 'Invitation passkey verified successfully');
  } catch (error: any) {
    return errorResponse(res, error.message, 400);
  }
});

// Accept invitation passkey & activate account (Public onboarding)
router.post(
  '/accept',
  validateRequest({ body: acceptInvitationSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await invitationsService.acceptInvitation(req.body, req.ip);
      return successResponse(
        res,
        result,
        'Account created and activated successfully! Welcome to ApartAI.',
        201
      );
    } catch (error: any) {
      return errorResponse(res, error.message, 400);
    }
  }
);

// Revoke an invitation (Admin only)
router.patch(
  '/:id/revoke',
  authenticateJwt,
  requireRoles([Role.ADMIN]),
  async (req: Request, res: Response) => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const result = await invitationsService.revokeInvitation(req.user!.userId, id, req.ip);
      return successResponse(res, result, 'Invitation passkey revoked successfully');
    } catch (error: any) {
      return errorResponse(
        res,
        error.message,
        error.statusCode || (error.message?.includes('Access denied') ? 403 : 400)
      );
    }
  }
);

export const invitationsRouter = router;
