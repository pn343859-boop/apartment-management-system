/**
 * Complaints & Maintenance Work Orders Service (Phase 14)
 * Handles full complaints lifecycle: creation, filtering, technician assignment,
 * status transitions, resident resolution verification, satisfaction rating,
 * real-time in-app notifications, and audit logging.
 */

import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { IssueCategory, IssuePriority, IssueStatus, NotificationType, Role } from '@prisma/client';
import {
  CreateIssueInput,
  AssignIssueInput,
  UpdateIssueStatusInput,
  ResidentFeedbackInput,
} from './issues.validation';
import {
  assertAdminOwnsBuilding,
  getAdminBuildingIds,
  getBuildingAdminIds,
  resolveAdminBuildingId,
} from '../../utils/tenantScope';

export interface UserContext {
  userId: string;
  email: string;
  role: Role;
  name?: string;
}

export class IssuesService {
  /**
   * Create a new complaint / maintenance ticket
   */
  async createIssue(user: UserContext, input: CreateIssueInput, ipAddress?: string) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      include: {
        residentProfile: { include: { flat: true } },
        building: true,
      },
    });

    if (!dbUser) {
      throw new Error('User not found');
    }

    // Determine and validate target building
    let targetBuildingId: string | null = null;
    if (user.role === Role.ADMIN) {
      targetBuildingId = await resolveAdminBuildingId(
        {
          userId: dbUser.id,
          email: dbUser.email,
          role: dbUser.role,
          buildingId: dbUser.buildingId,
        },
        input.buildingId
      );
    } else {
      targetBuildingId =
        dbUser.buildingId || dbUser.residentProfile?.flat?.buildingId || null;
      if (input.buildingId && targetBuildingId && input.buildingId !== targetBuildingId) {
        throw new Error('Access denied: Cannot report issues for another building');
      }
    }

    if (!targetBuildingId) {
      throw new Error('Building ID could not be identified for this issue');
    }

    // Determine target flat
    let targetFlatId: string | null = null;
    if (input.flatId) {
      const flat = await prisma.flat.findUnique({
        where: { id: input.flatId },
      });
      if (!flat || flat.buildingId !== targetBuildingId) {
        throw new Error('Selected flat does not belong to this building');
      }
      targetFlatId = flat.id;
    } else if (dbUser.residentProfile) {
      targetFlatId = dbUser.residentProfile.flatId;
    }

    const issue = await prisma.issue.create({
      data: {
        title: input.title,
        description: input.description,
        category: input.category,
        priority: input.priority || IssuePriority.MEDIUM,
        status: IssueStatus.OPEN,
        buildingId: targetBuildingId,
        flatId: targetFlatId,
        reporterId: user.userId,
      },
      include: {
        flat: { select: { flatNumber: true, floor: true, block: true } },
        reporter: { select: { id: true, name: true, email: true, phone: true } },
        building: { select: { id: true, name: true, code: true } },
      },
    });

    // Notify building admins responsible for this building only
    const adminIds = await getBuildingAdminIds(targetBuildingId);

    if (adminIds.length > 0) {
      await prisma.notification.createMany({
        data: adminIds.map((adminUserId) => ({
          userId: adminUserId,
          type: NotificationType.COMPLAINT_UPDATE,
          title: `New Maintenance Ticket: ${issue.title}`,
          message: `Unit ${issue.flat?.flatNumber || 'Common Area'} reported [${issue.category}] (${issue.priority} priority).`,
        })),
      });
    }

    await recordAuditLog({
      userId: user.userId,
      action: 'CREATE_ISSUE',
      resource: 'Issue',
      resourceId: issue.id,
      ipAddress,
      metadata: {
        title: issue.title,
        category: issue.category,
        priority: issue.priority,
        buildingId: targetBuildingId,
        flatId: targetFlatId,
      },
    });

    return issue;
  }

  /**
   * List issues with role-aware scoping and multi-dimensional filters
   */
  async listIssues(
    user: UserContext,
    filters: {
      buildingId?: string;
      status?: IssueStatus;
      category?: IssueCategory;
      priority?: IssuePriority;
      assignedToId?: string;
      reporterId?: string;
      search?: string;
    }
  ) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      include: { residentProfile: true, staffProfile: true },
    });

    if (!dbUser) {
      throw new Error('User not found');
    }

    const where: any = {};

    // Role-based visibility scoping
    if (user.role === Role.RESIDENT) {
      // Residents can view their own reported tickets or tickets for their flat
      where.OR = [
        { reporterId: user.userId },
        ...(dbUser.residentProfile ? [{ flatId: dbUser.residentProfile.flatId }] : []),
      ];
    } else if (user.role === Role.STAFF) {
      const staffBuildingId = dbUser.buildingId;
      if (staffBuildingId) {
        where.buildingId = staffBuildingId;
      }
      if (filters.assignedToId) {
        where.assignedToId = filters.assignedToId;
      }
    } else {
      // ADMIN - strictly scoped to owned buildings
      if (filters.buildingId) {
        await assertAdminOwnsBuilding(dbUser.id, filters.buildingId);
        where.buildingId = filters.buildingId;
      } else if (dbUser.buildingId) {
        where.buildingId = dbUser.buildingId;
      } else {
        const ownedIds = await getAdminBuildingIds({
          userId: dbUser.id,
          email: dbUser.email,
          role: dbUser.role,
          buildingId: dbUser.buildingId,
        });
        where.buildingId = { in: ownedIds };
      }
      if (filters.assignedToId) {
        where.assignedToId = filters.assignedToId;
      }
      if (filters.reporterId) {
        where.reporterId = filters.reporterId;
      }
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.category) {
      where.category = filters.category;
    }

    if (filters.priority) {
      where.priority = filters.priority;
    }

    if (filters.search) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { title: { contains: filters.search, mode: 'insensitive' } },
            { description: { contains: filters.search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const issues = await prisma.issue.findMany({
      where,
      include: {
        flat: { select: { id: true, flatNumber: true, floor: true, block: true } },
        reporter: { select: { id: true, name: true, email: true, phone: true } },
        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            staffProfile: { select: { designation: true, assignedShift: true } },
          },
        },
        building: { select: { id: true, name: true, code: true } },
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    return issues;
  }

  /**
   * Get single issue details by ID
   */
  async getIssueById(user: UserContext, issueId: string) {
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      include: {
        flat: { select: { id: true, flatNumber: true, floor: true, block: true } },
        reporter: { select: { id: true, name: true, email: true, phone: true } },
        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            staffProfile: { select: { designation: true, assignedShift: true } },
          },
        },
        building: { select: { id: true, name: true, code: true } },
      },
    });

    if (!issue) {
      throw new Error('Issue not found');
    }

    // Role access authorization check
    if (user.role === Role.ADMIN) {
      await assertAdminOwnsBuilding(user.userId, issue.buildingId);
    } else if (user.role === Role.RESIDENT) {
      const isReporter = issue.reporterId === user.userId;
      const resident = await prisma.residentProfile.findUnique({
        where: { userId: user.userId },
      });
      const isFlatResident = resident && issue.flatId === resident.flatId;
      if (!isReporter && !isFlatResident) {
        throw new Error('Access denied: You do not have permission to view this ticket');
      }
    } else {
      const staffOrSec = await prisma.user.findUnique({
        where: { id: user.userId },
        select: { buildingId: true },
      });
      if (staffOrSec?.buildingId !== issue.buildingId) {
        throw new Error('Access denied: Issue belongs to another building');
      }
    }

    return issue;
  }

  /**
   * Assign or reassign issue to a technician/staff member (Admin only)
   */
  async assignIssue(adminId: string, issueId: string, input: AssignIssueInput, ipAddress?: string) {
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      include: { reporter: true, flat: true },
    });

    if (!issue) {
      throw new Error('Issue not found');
    }

    await assertAdminOwnsBuilding(adminId, issue.buildingId);

    // Verify technician is an active staff member in the same building
    const technician = await prisma.user.findFirst({
      where: {
        id: input.technicianId,
        role: Role.STAFF,
        isActive: true,
      },
      include: { staffProfile: true },
    });

    if (!technician || !technician.staffProfile) {
      throw new Error('Selected user is not an active staff member');
    }

    if (technician.buildingId && technician.buildingId !== issue.buildingId) {
      throw new Error('Technician belongs to another building');
    }

    // Determine status: if currently OPEN, transition to IN_PROGRESS
    const nextStatus = issue.status === IssueStatus.OPEN ? IssueStatus.IN_PROGRESS : issue.status;

    const updated = await prisma.issue.update({
      where: { id: issueId },
      data: {
        assignedToId: technician.id,
        status: nextStatus,
      },
      include: {
        assignedTo: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            staffProfile: { select: { designation: true, assignedShift: true } },
          },
        },
        flat: { select: { flatNumber: true } },
        reporter: { select: { id: true, name: true, email: true } },
      },
    });

    // Notify technician of assignment
    await prisma.notification.create({
      data: {
        userId: technician.id,
        type: NotificationType.COMPLAINT_UPDATE,
        title: `Work Order Assigned: #${issue.id.slice(0, 8)}`,
        message: `You were assigned ticket "${issue.title}" (${issue.priority} priority) for Unit ${issue.flat?.flatNumber || 'Common Area'}.`,
      },
    });

    // Notify reporting resident of technician assignment
    await prisma.notification.create({
      data: {
        userId: issue.reporterId,
        type: NotificationType.COMPLAINT_UPDATE,
        title: 'Technician Assigned',
        message: `${technician.name} (${technician.staffProfile.designation}) has been assigned to your ticket "${issue.title}".`,
      },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'ASSIGN_ISSUE',
      resource: 'Issue',
      resourceId: issue.id,
      ipAddress,
      metadata: {
        technicianId: technician.id,
        technicianName: technician.name,
        previousStatus: issue.status,
        newStatus: nextStatus,
        notes: input.notes,
      },
    });

    return updated;
  }

  /**
   * Update issue status & resolution (Staff or Admin)
   */
  async updateIssueStatus(
    user: UserContext,
    issueId: string,
    input: UpdateIssueStatusInput,
    ipAddress?: string
  ) {
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      include: { reporter: true, assignedTo: true },
    });

    if (!issue) {
      throw new Error('Issue not found');
    }

    if (user.role === Role.ADMIN) {
      await assertAdminOwnsBuilding(user.userId, issue.buildingId);
    } else if (user.role === Role.STAFF) {
      const staffUser = await prisma.user.findUnique({
        where: { id: user.userId },
        select: { buildingId: true },
      });
      if (staffUser?.buildingId !== issue.buildingId) {
        throw new Error('Access denied: Issue belongs to another building');
      }
    }

    // Permission check: Admin or assigned technician
    let staffClaimed = false;
    if (user.role === Role.STAFF && issue.assignedToId !== user.userId) {
      // If issue is unassigned and staff wants to claim/work on it:
      if (!issue.assignedToId && (input.status === IssueStatus.IN_PROGRESS || input.status === IssueStatus.RESOLVED)) {
        staffClaimed = true;
      } else {
        throw new Error('Access denied: You are not assigned to this work order');
      }
    }

    // Validation for RESOLVED status: requires resolution text
    if (input.status === IssueStatus.RESOLVED && !input.resolution && !issue.resolution) {
      throw new Error('Resolution notes are required when marking an issue as RESOLVED');
    }

    const data: any = {
      status: input.status,
    };

    if (input.resolution) {
      data.resolution = input.resolution;
    }

    if (input.status === IssueStatus.RESOLVED) {
      data.resolvedAt = new Date();
    } else if (input.status === IssueStatus.IN_PROGRESS) {
      // If reopening or starting
      data.resolvedAt = null;
    } else if (input.status === IssueStatus.CLOSED) {
      data.closedAt = new Date();
    }

    // If staff self-claimed
    if (user.role === Role.STAFF && staffClaimed) {
      data.assignedToId = user.userId;
    }

    const updated = await prisma.issue.update({
      where: { id: issueId },
      data,
      include: {
        flat: { select: { flatNumber: true } },
        assignedTo: { select: { id: true, name: true } },
        reporter: { select: { id: true, name: true } },
      },
    });

    // Notify resident of progress or resolution
    let notifTitle = `Work Order Update: ${input.status}`;
    let notifMsg = `Your ticket "${issue.title}" status has changed to ${input.status}.`;
    if (input.status === IssueStatus.RESOLVED) {
      notifTitle = 'Maintenance Issue Resolved';
      notifMsg = `Your ticket "${issue.title}" has been resolved: "${input.resolution || issue.resolution}". Please verify and submit satisfaction rating.`;
    }

    await prisma.notification.create({
      data: {
        userId: issue.reporterId,
        type: NotificationType.COMPLAINT_UPDATE,
        title: notifTitle,
        message: notifMsg,
      },
    });

    await recordAuditLog({
      userId: user.userId,
      action: input.status === IssueStatus.RESOLVED ? 'RESOLVE_ISSUE' : 'UPDATE_ISSUE_STATUS',
      resource: 'Issue',
      resourceId: issue.id,
      ipAddress,
      metadata: {
        previousStatus: issue.status,
        newStatus: input.status,
        resolution: input.resolution,
        notes: input.notes,
      },
    });

    return updated;
  }

  /**
   * Submit resident resolution verification and satisfaction rating
   */
  async submitResidentFeedback(
    user: UserContext,
    issueId: string,
    input: ResidentFeedbackInput,
    ipAddress?: string
  ) {
    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      include: { reporter: true, assignedTo: true },
    });

    if (!issue) {
      throw new Error('Issue not found');
    }

    // Verify authenticated user is the reporter or flat resident
    const isReporter = issue.reporterId === user.userId;
    const resident = await prisma.residentProfile.findUnique({
      where: { userId: user.userId },
    });
    const isFlatResident = resident && issue.flatId === resident.flatId;

    if (!isReporter && !isFlatResident && user.role !== Role.ADMIN) {
      throw new Error('Access denied: Only the reporting resident can submit feedback');
    }

    // Issue must be RESOLVED or already CLOSED
    if (issue.status !== IssueStatus.RESOLVED && issue.status !== IssueStatus.CLOSED) {
      throw new Error('Feedback can only be submitted after the issue has been marked RESOLVED');
    }

    const updated = await prisma.issue.update({
      where: { id: issueId },
      data: {
        rating: input.rating,
        feedback: input.feedback || null,
        status: IssueStatus.CLOSED,
        closedAt: new Date(),
      },
      include: {
        assignedTo: { select: { id: true, name: true } },
        reporter: { select: { id: true, name: true } },
      },
    });

    // Notify assigned technician if available
    if (issue.assignedToId) {
      await prisma.notification.create({
        data: {
          userId: issue.assignedToId,
          type: NotificationType.COMPLAINT_UPDATE,
          title: 'Resident Feedback Received',
          message: `Resident submitted a ${input.rating}-star rating for "${issue.title}": "${input.feedback || 'Work verified and accepted'}".`,
        },
      });
    }

    await recordAuditLog({
      userId: user.userId,
      action: 'ISSUE_FEEDBACK',
      resource: 'Issue',
      resourceId: issue.id,
      ipAddress,
      metadata: {
        rating: input.rating,
        feedback: input.feedback,
        previousStatus: issue.status,
        newStatus: IssueStatus.CLOSED,
      },
    });

    return updated;
  }

  /**
   * Get administrative complaints statistics, SLA metrics, and staff workload
   */
  async getComplaintsStats(adminId: string, buildingId?: string) {
    const admin = await prisma.user.findUnique({
      where: { id: adminId },
    });

    if (!admin) {
      throw new Error('Admin not found');
    }

    let where: any;
    let targetBuildingId: string | null = null;
    if (buildingId) {
      await assertAdminOwnsBuilding(adminId, buildingId);
      targetBuildingId = buildingId;
      where = { buildingId };
    } else if (admin.buildingId) {
      await assertAdminOwnsBuilding(adminId, admin.buildingId);
      targetBuildingId = admin.buildingId;
      where = { buildingId: admin.buildingId };
    } else {
      const ownedIds = await getAdminBuildingIds({
        userId: admin.id,
        email: admin.email,
        role: admin.role,
        buildingId: admin.buildingId,
      });
      where = { buildingId: { in: ownedIds } };
    }

    const [issues, technicians] = await Promise.all([
      prisma.issue.findMany({
        where,
        include: {
          assignedTo: { select: { id: true, name: true } },
        },
      }),
      prisma.user.findMany({
        where: {
          role: Role.STAFF,
          isActive: true,
          ...(targetBuildingId ? { buildingId: targetBuildingId } : where),
        },
        include: {
          staffProfile: { select: { designation: true, assignedShift: true } },
          assignedIssues: {
            where,
            select: { id: true, status: true },
          },
        },
      }),
    ]);

    const totalTickets = issues.length;
    const openCount = issues.filter((i) => i.status === IssueStatus.OPEN).length;
    const inProgressCount = issues.filter((i) => i.status === IssueStatus.IN_PROGRESS).length;
    const resolvedCount = issues.filter((i) => i.status === IssueStatus.RESOLVED).length;
    const closedCount = issues.filter((i) => i.status === IssueStatus.CLOSED).length;

    const criticalCount = issues.filter((i) => i.priority === IssuePriority.CRITICAL).length;
    const highCount = issues.filter((i) => i.priority === IssuePriority.HIGH).length;

    // Calculate category breakdown
    const categoryBreakdown: Record<string, number> = {};
    for (const cat of Object.values(IssueCategory)) {
      categoryBreakdown[cat] = issues.filter((i) => i.category === cat).length;
    }

    // Calculate priority breakdown
    const priorityBreakdown: Record<string, number> = {};
    for (const prio of Object.values(IssuePriority)) {
      priorityBreakdown[prio] = issues.filter((i) => i.priority === prio).length;
    }

    // Calculate average satisfaction rating
    const ratedIssues = issues.filter((i) => typeof i.rating === 'number' && i.rating > 0);
    const averageRating =
      ratedIssues.length > 0
        ? Math.round(
            (ratedIssues.reduce((acc, curr) => acc + (curr.rating || 0), 0) / ratedIssues.length) * 10
          ) / 10
        : 5.0;

    // Technician workload roster
    const technicianWorkload = technicians.map((tech) => {
      const active = tech.assignedIssues.filter(
        (i) => i.status === IssueStatus.OPEN || i.status === IssueStatus.IN_PROGRESS
      ).length;
      const completed = tech.assignedIssues.filter(
        (i) => i.status === IssueStatus.RESOLVED || i.status === IssueStatus.CLOSED
      ).length;
      return {
        id: tech.id,
        name: tech.name,
        designation: tech.staffProfile?.designation || 'Technician',
        assignedShift: tech.staffProfile?.assignedShift || 'MORNING',
        totalAssigned: tech.assignedIssues.length,
        activeCount: active,
        completedCount: completed,
      };
    });

    return {
      overview: {
        totalTickets,
        activeTickets: openCount + inProgressCount,
        openCount,
        inProgressCount,
        resolvedCount,
        closedCount,
        criticalCount,
        highCount,
        averageRating,
        totalFeedbackCount: ratedIssues.length,
      },
      categoryBreakdown,
      priorityBreakdown,
      technicianWorkload,
    };
  }
}

export const issuesService = new IssuesService();
