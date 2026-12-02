import { Request, Response, Router } from 'express';
import { authService } from './auth.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';
import { validateRequest } from '../../middleware/validate.middleware';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { loginSchema, changePasswordSchema, adminRegisterSchema } from './auth.validation';
import { acceptInvitationSchema } from '../invitations/invitations.validation';

const router = Router();

// New Admin Registration Portal Endpoint (creates new isolated Apartment + Admin account)
router.post(
  '/admin/register',
  validateRequest({ body: adminRegisterSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await authService.adminRegister(req.body, req.ip);
      return successResponse(
        res,
        result,
        'Administrator account and apartment workspace created successfully',
        201
      );
    } catch (error: any) {
      return errorResponse(res, error.message || 'Registration failed', error.statusCode || 400);
    }
  }
);

// Admin Login Portal Endpoint
router.post(
  '/admin/login',
  validateRequest({ body: loginSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await authService.adminLogin(req.body, req.ip);
      return successResponse(res, result, 'Admin login successful');
    } catch (error: any) {
      return errorResponse(res, error.message || 'Login failed', 401);
    }
  }
);

// Unified User Login Portal Endpoint (Resident, Staff, Security)
router.post(
  '/user/login',
  validateRequest({ body: loginSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await authService.userLogin(req.body, req.ip);
      return successResponse(res, result, 'User login successful');
    } catch (error: any) {
      return errorResponse(res, error.message || 'Login failed', 401);
    }
  }
);

// Current Authenticated User Profile
router.get('/me', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const user = await authService.getCurrentUser(req.user!.userId);
    return successResponse(res, user, 'Profile retrieved successfully');
  } catch (error: any) {
    return errorResponse(res, error.message || 'Failed to retrieve profile', 404);
  }
});

// Update Preferred Language
router.patch('/me/language', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const { language } = req.body;
    if (!language || typeof language !== 'string') {
      return errorResponse(res, 'Valid language code is required', 400);
    }
    const updated = await authService.updateUserLanguage(req.user!.userId, language);
    return successResponse(res, { language: updated }, 'Language preference updated successfully');
  } catch (error: any) {
    return errorResponse(res, error.message || 'Failed to update language preference', 500);
  }
});

// Change Password
router.post(
  '/change-password',
  authenticateJwt,
  validateRequest({ body: changePasswordSchema }),
  async (req: Request, res: Response) => {
    try {
      const result = await authService.changePassword(req.user!.userId, req.body, req.ip);
      return successResponse(res, result, 'Password changed successfully');
    } catch (error: any) {
      return errorResponse(res, error.message || 'Failed to change password', 400);
    }
  }
);

// Accept invitation passkey & register (Auth alias)
router.post(
  '/accept-invitation',
  validateRequest({ body: acceptInvitationSchema }),
  async (req: Request, res: Response) => {
    try {
      const { invitationsService } = await import('../invitations/invitations.service');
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

export const authRouter = router;
