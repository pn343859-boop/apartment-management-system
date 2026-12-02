import { Request, Response, Router } from 'express';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { notificationsService } from './notifications.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';

const router = Router();

// Enforce JWT authentication on all notification endpoints
router.use(authenticateJwt);

/**
 * GET /api/notifications
 * Get paginated list of user notifications
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const isReadParam = req.query.isRead;
    const isRead = isReadParam !== undefined ? isReadParam === 'true' : undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    const result = await notificationsService.getUserNotifications(req.user!.userId, {
      isRead,
      limit,
      offset,
    });

    return successResponse(res, result, 'Notifications retrieved');
  } catch (error: any) {
    return errorResponse(res, error.message || 'Failed to retrieve notifications', 500);
  }
});

/**
 * GET /api/notifications/unread-count
 * Fast unread counter for notification bell badge
 */
router.get('/unread-count', async (req: Request, res: Response) => {
  try {
    const count = await notificationsService.getUnreadCount(req.user!.userId);
    return successResponse(res, { unreadCount: count }, 'Unread count retrieved');
  } catch (error: any) {
    return errorResponse(res, error.message || 'Failed to retrieve unread count', 500);
  }
});

/**
 * PATCH /api/notifications/read-all
 * Mark all user notifications as read
 */
router.patch('/read-all', async (req: Request, res: Response) => {
  try {
    const result = await notificationsService.markAllAsRead(req.user!.userId);
    return successResponse(res, result, 'All notifications marked as read');
  } catch (error: any) {
    return errorResponse(res, error.message || 'Failed to mark all as read', 500);
  }
});

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read
 */
router.patch('/:id/read', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const updated = await notificationsService.markAsRead(id, req.user!.userId);
    return successResponse(res, updated, 'Notification marked as read');
  } catch (error: any) {
    const status = error.message.includes('not found')
      ? 404
      : error.message.includes('Access denied')
      ? 403
      : 500;
    return errorResponse(res, error.message, status);
  }
});

/**
 * DELETE /api/notifications/:id
 * Delete/dismiss a notification
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    await notificationsService.deleteNotification(id, req.user!.userId);
    return successResponse(res, null, 'Notification dismissed');
  } catch (error: any) {
    const status = error.message.includes('not found')
      ? 404
      : error.message.includes('Access denied')
      ? 403
      : 500;
    return errorResponse(res, error.message, status);
  }
});

export const notificationsRouter = router;
