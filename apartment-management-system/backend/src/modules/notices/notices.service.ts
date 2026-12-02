/**
 * Notice Board, Community Announcements & Emergency Broadcasts Service (Phase 15)
 * Handles publication of categorized announcements, pinning, scheduled expiration,
 * emergency broadcasts, audience targeting (ALL, RESIDENTS, STAFF, SECURITY),
 * notification fan-out, readership / acknowledgment tracking, and audit logging.
 */

import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import {
  NoticeAudience,
  NoticePriority,
  NoticeCategory,
  NotificationType,
  Role,
} from '@prisma/client';
import {
  CreateNoticeInput,
  UpdateNoticeInput,
  NoticeFilters,
} from './notices.validation';
import {
  assertAdminOwnsBuilding,
  assertBuildingAccess,
  resolveAdminBuildingId,
} from '../../utils/tenantScope';

export interface UserContext {
  userId: string;
  email: string;
  role: Role;
  name?: string;
}

export class NoticesService {
  /**
   * Publish a new community notice or emergency broadcast (Admin only)
   */
  async createNotice(user: UserContext, input: CreateNoticeInput, ipAddress?: string) {
    if (user.role !== Role.ADMIN) {
      throw new Error('Access denied: Only property administrators can publish notices');
    }

    const admin = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { id: true, email: true, role: true, buildingId: true, name: true },
    });

    if (!admin) {
      throw new Error('Admin user not found');
    }

    const targetBuildingId = await resolveAdminBuildingId(
      {
        userId: admin.id,
        email: admin.email,
        role: admin.role,
        buildingId: admin.buildingId,
      },
      input.buildingId
    );

    // Verify building exists
    const building = await prisma.building.findUnique({
      where: { id: targetBuildingId },
    });
    if (!building) {
      throw new Error('Target building not found');
    }

    // If emergency broadcast, automatically enforce URGENT priority and EMERGENCY category if general
    const isEmergency = input.isEmergency ?? false;
    const priority = isEmergency
      ? NoticePriority.URGENT
      : input.priority || NoticePriority.NORMAL;
    const category =
      isEmergency && input.category === NoticeCategory.GENERAL
        ? NoticeCategory.EMERGENCY
        : input.category || NoticeCategory.GENERAL;

    const notice = await prisma.notice.create({
      data: {
        buildingId: targetBuildingId,
        authorId: user.userId,
        title: input.title,
        content: input.content,
        audience: input.audience || NoticeAudience.ALL,
        priority,
        category,
        isPinned: input.isPinned ?? false,
        isEmergency,
        attachmentUrl: input.attachmentUrl || null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      },
      include: {
        author: { select: { id: true, name: true, role: true } },
        building: { select: { id: true, name: true, code: true } },
      },
    });

    // Determine target users for notification fan-out
    const audienceFilter: any = {
      buildingId: targetBuildingId,
      isActive: true,
      NOT: { id: user.userId }, // Skip author
    };

    if (notice.audience === NoticeAudience.RESIDENTS) {
      audienceFilter.role = Role.RESIDENT;
    } else if (notice.audience === NoticeAudience.STAFF) {
      audienceFilter.role = Role.STAFF;
    } else if (notice.audience === NoticeAudience.SECURITY) {
      audienceFilter.role = Role.SECURITY;
    }

    const targetUsers = await prisma.user.findMany({
      where: audienceFilter,
      select: { id: true },
    });

    // Create in-app notifications
    const notifTitle = isEmergency
      ? `EMERGENCY ALERT: ${notice.title}`
      : `New Announcement: ${notice.title}`;
    const notifMessage = isEmergency
      ? `HIGH URGENCY: ${notice.content.slice(0, 180)}`
      : notice.content.slice(0, 150);

    if (targetUsers.length > 0) {
      await prisma.notification.createMany({
        data: targetUsers.map((u) => ({
          userId: u.id,
          type: NotificationType.BUILDING_ANNOUNCEMENT,
          title: notifTitle,
          message: notifMessage,
          metadata: {
            noticeId: notice.id,
            isEmergency: notice.isEmergency,
            priority: notice.priority,
            category: notice.category,
            audience: notice.audience,
          },
        })),
      });
    }

    // Record immutable audit log
    await recordAuditLog({
      userId: user.userId,
      action: isEmergency ? 'EMERGENCY_BROADCAST' : 'CREATE_NOTICE',
      resource: 'Notice',
      resourceId: notice.id,
      ipAddress,
      metadata: {
        title: notice.title,
        audience: notice.audience,
        category: notice.category,
        priority: notice.priority,
        isEmergency: notice.isEmergency,
        isPinned: notice.isPinned,
        recipientsNotifiedCount: targetUsers.length,
      },
    });

    return {
      ...notice,
      acknowledgmentCount: 0,
      isAcknowledgedByCurrentUser: false,
    };
  }

  /**
   * List notices scoped to user's building and audience permissions
   */
  async listNotices(user: UserContext, filters: NoticeFilters = {}) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      include: {
        residentProfile: { include: { flat: true } },
      },
    });

    if (!dbUser) {
      throw new Error('User not found');
    }

    let targetBuildingId: string;
    if (user.role === Role.ADMIN) {
      targetBuildingId = await resolveAdminBuildingId(
        {
          userId: dbUser.id,
          email: dbUser.email,
          role: dbUser.role,
          buildingId: dbUser.buildingId,
        },
        filters.buildingId
      );
    } else {
      const userBuildingId = dbUser.buildingId || dbUser.residentProfile?.flat?.buildingId;
      if (!userBuildingId) {
        throw new Error('Building ID could not be identified');
      }
      if (filters.buildingId && filters.buildingId !== userBuildingId) {
        throw new Error('Access denied: Cross-building data access is strictly prohibited');
      }
      targetBuildingId = userBuildingId;
    }

    const where: any = {
      buildingId: targetBuildingId,
    };

    // Audience isolation based on user role
    if (user.role === Role.ADMIN) {
      if (filters.audience) {
        where.audience = filters.audience;
      }
    } else if (user.role === Role.RESIDENT) {
      where.audience = { in: [NoticeAudience.ALL, NoticeAudience.RESIDENTS] };
    } else if (user.role === Role.STAFF) {
      where.audience = { in: [NoticeAudience.ALL, NoticeAudience.STAFF] };
    } else if (user.role === Role.SECURITY) {
      where.audience = { in: [NoticeAudience.ALL, NoticeAudience.SECURITY] };
    }

    // Filters
    if (filters.category) {
      where.category = filters.category;
    }

    if (filters.priority) {
      where.priority = filters.priority;
    }

    if (filters.isEmergency !== undefined) {
      where.isEmergency = filters.isEmergency;
    }

    if (filters.isPinned !== undefined) {
      where.isPinned = filters.isPinned;
    }

    // Expiration handling: by default filter out expired notices unless activeOnly = false
    if (filters.activeOnly !== false) {
      const now = new Date();
      where.OR = [
        { expiresAt: null },
        { expiresAt: { gt: now } },
      ];
    }

    // Search query
    if (filters.search && filters.search.trim()) {
      const s = filters.search.trim();
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { title: { contains: s, mode: 'insensitive' } },
            { content: { contains: s, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const notices = await prisma.notice.findMany({
      where,
      include: {
        author: { select: { id: true, name: true, role: true } },
        building: { select: { id: true, name: true, code: true } },
        acknowledgments: { select: { userId: true, readAt: true } },
      },
      orderBy: [
        { isPinned: 'desc' },
        { isEmergency: 'desc' },
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    return notices.map((n) => {
      const isAcknowledged = n.acknowledgments.some((a) => a.userId === user.userId);
      const acknowledgmentCount = n.acknowledgments.length;
      const { acknowledgments, ...rest } = n;
      return {
        ...rest,
        acknowledgmentCount,
        isAcknowledgedByCurrentUser: isAcknowledged,
      };
    });
  }

  /**
   * Get single notice detail by ID with audience authorization check
   */
  async getNoticeById(user: UserContext, noticeId: string) {
    const notice = await prisma.notice.findUnique({
      where: { id: noticeId },
      include: {
        author: { select: { id: true, name: true, role: true } },
        building: { select: { id: true, name: true, code: true } },
        acknowledgments: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                residentProfile: {
                  select: { flat: { select: { flatNumber: true } } },
                },
                staffProfile: { select: { designation: true } },
                securityProfile: { select: { badgeNumber: true } },
              },
            },
          },
          orderBy: { readAt: 'desc' },
        },
      },
    });

    if (!notice) {
      throw new Error('Notice not found');
    }

    // Building ownership / membership isolation check
    if (user.role === Role.ADMIN) {
      await assertAdminOwnsBuilding(user.userId, notice.buildingId);
    } else {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.userId },
        select: { buildingId: true, residentProfile: { select: { flat: { select: { buildingId: true } } } } },
      });
      const userBuildingId = dbUser?.buildingId || dbUser?.residentProfile?.flat?.buildingId;
      if (userBuildingId !== notice.buildingId) {
        throw new Error('Access denied: You do not have permission to view this notice');
      }
    }

    // Audience authorization check
    if (user.role === Role.RESIDENT) {
      if (notice.audience !== NoticeAudience.ALL && notice.audience !== NoticeAudience.RESIDENTS) {
        throw new Error('Access denied: You do not have permission to view this notice');
      }
    } else if (user.role === Role.STAFF) {
      if (notice.audience !== NoticeAudience.ALL && notice.audience !== NoticeAudience.STAFF) {
        throw new Error('Access denied: You do not have permission to view this notice');
      }
    } else if (user.role === Role.SECURITY) {
      if (notice.audience !== NoticeAudience.ALL && notice.audience !== NoticeAudience.SECURITY) {
        throw new Error('Access denied: You do not have permission to view this notice');
      }
    }

    const isAcknowledged = notice.acknowledgments.some((a) => a.userId === user.userId);
    const acknowledgmentCount = notice.acknowledgments.length;

    // For non-admin, omit the detailed acknowledgments user list for privacy
    if (user.role !== Role.ADMIN) {
      const { acknowledgments, ...rest } = notice;
      return {
        ...rest,
        acknowledgmentCount,
        isAcknowledgedByCurrentUser: isAcknowledged,
      };
    }

    return {
      ...notice,
      acknowledgmentCount,
      isAcknowledgedByCurrentUser: isAcknowledged,
    };
  }

  /**
   * User acknowledges / marks notice as read
   */
  async acknowledgeNotice(user: UserContext, noticeId: string) {
    const notice = await prisma.notice.findUnique({
      where: { id: noticeId },
      select: { id: true, buildingId: true, audience: true },
    });

    if (!notice) {
      throw new Error('Notice not found');
    }

    // Building ownership / membership isolation check
    if (user.role === Role.ADMIN) {
      await assertAdminOwnsBuilding(user.userId, notice.buildingId);
    } else {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.userId },
        select: { buildingId: true, residentProfile: { select: { flat: { select: { buildingId: true } } } } },
      });
      const userBuildingId = dbUser?.buildingId || dbUser?.residentProfile?.flat?.buildingId;
      if (userBuildingId !== notice.buildingId) {
        throw new Error('Access denied: Notice belongs to another building');
      }
    }

    // Audience check
    if (user.role === Role.RESIDENT) {
      if (notice.audience !== NoticeAudience.ALL && notice.audience !== NoticeAudience.RESIDENTS) {
        throw new Error('Access denied: Notice is not intended for residents');
      }
    } else if (user.role === Role.STAFF) {
      if (notice.audience !== NoticeAudience.ALL && notice.audience !== NoticeAudience.STAFF) {
        throw new Error('Access denied: Notice is not intended for staff');
      }
    } else if (user.role === Role.SECURITY) {
      if (notice.audience !== NoticeAudience.ALL && notice.audience !== NoticeAudience.SECURITY) {
        throw new Error('Access denied: Notice is not intended for security');
      }
    }

    const ack = await prisma.noticeAcknowledgment.upsert({
      where: {
        noticeId_userId: {
          noticeId,
          userId: user.userId,
        },
      },
      create: {
        noticeId,
        userId: user.userId,
        readAt: new Date(),
      },
      update: {
        readAt: new Date(),
      },
    });

    return {
      acknowledged: true,
      noticeId,
      readAt: ack.readAt,
    };
  }

  /**
   * Update notice details (Admin only)
   */
  async updateNotice(
    user: UserContext,
    noticeId: string,
    input: UpdateNoticeInput,
    ipAddress?: string
  ) {
    if (user.role !== Role.ADMIN) {
      throw new Error('Access denied: Only property administrators can update notices');
    }

    const existing = await prisma.notice.findUnique({
      where: { id: noticeId },
    });

    if (!existing) {
      throw new Error('Notice not found');
    }

    await assertAdminOwnsBuilding(user.userId, existing.buildingId);

    const updateData: any = {};
    if (input.title !== undefined) updateData.title = input.title;
    if (input.content !== undefined) updateData.content = input.content;
    if (input.audience !== undefined) updateData.audience = input.audience;
    if (input.priority !== undefined) updateData.priority = input.priority;
    if (input.category !== undefined) updateData.category = input.category;
    if (input.isPinned !== undefined) updateData.isPinned = input.isPinned;
    if (input.isEmergency !== undefined) {
      updateData.isEmergency = input.isEmergency;
      if (input.isEmergency) {
        updateData.priority = NoticePriority.URGENT;
      }
    }
    if (input.attachmentUrl !== undefined) updateData.attachmentUrl = input.attachmentUrl;
    if (input.expiresAt !== undefined) {
      updateData.expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    }

    const updated = await prisma.notice.update({
      where: { id: noticeId },
      data: updateData,
      include: {
        author: { select: { id: true, name: true, role: true } },
        building: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog({
      userId: user.userId,
      action: 'UPDATE_NOTICE',
      resource: 'Notice',
      resourceId: noticeId,
      ipAddress,
      metadata: {
        previousTitle: existing.title,
        updatedFields: Object.keys(updateData),
      },
    });

    return updated;
  }

  /**
   * Delete notice (Admin only)
   */
  async deleteNotice(user: UserContext, noticeId: string, ipAddress?: string) {
    if (user.role !== Role.ADMIN) {
      throw new Error('Access denied: Only property administrators can delete notices');
    }

    const notice = await prisma.notice.findUnique({
      where: { id: noticeId },
    });

    if (!notice) {
      throw new Error('Notice not found');
    }

    await assertAdminOwnsBuilding(user.userId, notice.buildingId);

    await prisma.notice.delete({
      where: { id: noticeId },
    });

    await recordAuditLog({
      userId: user.userId,
      action: 'DELETE_NOTICE',
      resource: 'Notice',
      resourceId: noticeId,
      ipAddress,
      metadata: {
        title: notice.title,
        category: notice.category,
        audience: notice.audience,
      },
    });

    return {
      deleted: true,
      id: noticeId,
    };
  }

  /**
   * Get active emergency broadcast banner for the current user's building
   */
  async getActiveEmergencyBroadcast(user: UserContext, buildingId?: string) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      include: { residentProfile: { include: { flat: true } } },
    });

    if (!dbUser) {
      throw new Error('User not found');
    }

    let targetBuildingId: string | null = null;
    if (user.role === Role.ADMIN) {
      try {
        targetBuildingId = await resolveAdminBuildingId(
          {
            userId: dbUser.id,
            email: dbUser.email,
            role: dbUser.role,
            buildingId: dbUser.buildingId,
          },
          buildingId
        );
      } catch (err: any) {
        if (buildingId) throw err;
        return null;
      }
    } else {
      const userBuildingId = dbUser.buildingId || dbUser.residentProfile?.flat?.buildingId || null;
      if (buildingId && userBuildingId && buildingId !== userBuildingId) {
        throw new Error('Access denied: Cross-building data access is strictly prohibited');
      }
      targetBuildingId = userBuildingId;
    }

    if (!targetBuildingId) {
      return null;
    }

    const now = new Date();
    const where: any = {
      buildingId: targetBuildingId,
      isEmergency: true,
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: now } },
      ],
    };

    if (user.role === Role.RESIDENT) {
      where.audience = { in: [NoticeAudience.ALL, NoticeAudience.RESIDENTS] };
    } else if (user.role === Role.STAFF) {
      where.audience = { in: [NoticeAudience.ALL, NoticeAudience.STAFF] };
    } else if (user.role === Role.SECURITY) {
      where.audience = { in: [NoticeAudience.ALL, NoticeAudience.SECURITY] };
    }

    const emergencyNotice = await prisma.notice.findFirst({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { name: true, role: true } },
        acknowledgments: { where: { userId: user.userId }, select: { id: true, readAt: true } },
      },
    });

    if (!emergencyNotice) {
      return null;
    }

    const isAcknowledged = emergencyNotice.acknowledgments.length > 0;
    const { acknowledgments, ...rest } = emergencyNotice;

    return {
      ...rest,
      isAcknowledgedByCurrentUser: isAcknowledged,
    };
  }

  /**
   * Analytics & Statistics for Community Notices (Admin only)
   */
  async getNoticesStats(user: UserContext, buildingId?: string) {
    if (user.role !== Role.ADMIN) {
      throw new Error('Access denied: Only property administrators can access notice analytics');
    }

    const admin = await prisma.user.findUnique({
      where: { id: user.userId },
      select: { id: true, email: true, role: true, buildingId: true },
    });

    if (!admin) {
      throw new Error('Admin user not found');
    }

    const targetBuildingId = await resolveAdminBuildingId(
      {
        userId: admin.id,
        email: admin.email,
        role: admin.role,
        buildingId: admin.buildingId,
      },
      buildingId
    );

    const now = new Date();

    const [
      totalNotices,
      activeNotices,
      emergencyNotices,
      pinnedNotices,
      allNoticesList,
      totalBuildingUsers,
    ] = await Promise.all([
      prisma.notice.count({ where: { buildingId: targetBuildingId } }),
      prisma.notice.count({
        where: {
          buildingId: targetBuildingId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
      prisma.notice.count({
        where: {
          buildingId: targetBuildingId,
          isEmergency: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
      prisma.notice.count({
        where: {
          buildingId: targetBuildingId,
          isPinned: true,
        },
      }),
      prisma.notice.findMany({
        where: { buildingId: targetBuildingId },
        select: {
          id: true,
          category: true,
          audience: true,
          _count: { select: { acknowledgments: true } },
        },
      }),
      prisma.user.count({
        where: { buildingId: targetBuildingId, isActive: true },
      }),
    ]);

    // Group by category
    const byCategory: Record<string, number> = {};
    const byAudience: Record<string, number> = {};
    let totalAcknowledgments = 0;

    for (const n of allNoticesList) {
      byCategory[n.category] = (byCategory[n.category] || 0) + 1;
      byAudience[n.audience] = (byAudience[n.audience] || 0) + 1;
      totalAcknowledgments += n._count.acknowledgments;
    }

    const avgAcknowledgmentsPerNotice =
      totalNotices > 0 ? Math.round((totalAcknowledgments / totalNotices) * 10) / 10 : 0;
    const overallReadershipRate =
      totalNotices > 0 && totalBuildingUsers > 0
        ? Math.min(100, Math.round((totalAcknowledgments / (totalNotices * totalBuildingUsers)) * 100))
        : 0;

    return {
      buildingId: targetBuildingId,
      totalNotices,
      activeNotices,
      emergencyNotices,
      pinnedNotices,
      totalBuildingUsers,
      totalAcknowledgments,
      avgAcknowledgmentsPerNotice,
      overallReadershipRate,
      byCategory,
      byAudience,
    };
  }
}

export const noticesService = new NoticesService();
