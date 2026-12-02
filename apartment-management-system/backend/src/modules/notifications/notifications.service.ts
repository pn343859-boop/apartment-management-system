import prisma from '../../config/prisma';

export interface GetNotificationsOptions {
  isRead?: boolean;
  limit?: number;
  offset?: number;
}

export class NotificationsService {
  /**
   * Get paginated notifications for a specific user
   */
  async getUserNotifications(userId: string, options: GetNotificationsOptions = {}) {
    const limit = Math.min(options.limit || 20, 50);
    const offset = options.offset || 0;

    const where: any = { userId };
    if (options.isRead !== undefined) {
      where.isRead = options.isRead;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return {
      notifications,
      pagination: {
        total,
        unreadCount,
        limit,
        offset,
        hasMore: offset + notifications.length < total,
      },
    };
  }

  /**
   * Fast unread notifications count query
   */
  async getUnreadCount(userId: string): Promise<number> {
    return prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    });
  }

  /**
   * Mark a specific notification as read (with user ownership check)
   */
  async markAsRead(notificationId: string, userId: string) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new Error('Notification not found');
    }

    if (notification.userId !== userId) {
      throw new Error('Access denied: You do not own this notification');
    }

    return prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  /**
   * Mark all unread notifications for a user as read
   */
  async markAllAsRead(userId: string) {
    const result = await prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });

    return {
      success: true,
      updatedCount: result.count,
    };
  }

  /**
   * Delete or dismiss a single notification
   */
  async deleteNotification(notificationId: string, userId: string) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new Error('Notification not found');
    }

    if (notification.userId !== userId) {
      throw new Error('Access denied: You do not own this notification');
    }

    return prisma.notification.delete({
      where: { id: notificationId },
    });
  }
}

export const notificationsService = new NotificationsService();
