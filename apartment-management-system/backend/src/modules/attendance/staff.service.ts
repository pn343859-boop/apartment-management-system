/**
 * Staff Operations Service (Phase 9 Implementation)
 * Handles staff dashboard aggregation, assigned maintenance work orders,
 * issue status transitions, resident notification dispatch, and audit logging.
 */

import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { attendanceService } from './attendance.service';
import { IssueStatus, NotificationType } from '@prisma/client';
import { getBuildingAdminIds } from '../../utils/tenantScope';

export class StaffService {
  /**
   * Get full staff dashboard data including profile, attendance, tasks, and notices
   */
  async getStaffOverview(userId: string) {
    const staff = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        staffProfile: true,
        building: true,
      },
    });

    if (!staff || !staff.staffProfile) {
      throw new Error('Staff profile not found');
    }

    const buildingId = staff.buildingId;
    if (!buildingId) {
      throw new Error('Staff member is not assigned to any building');
    }

    // Fetch attendance & tasks in parallel
    const [attendanceToday, assignedIssues, openUnassignedIssues, notices] = await Promise.all([
      attendanceService.getMyAttendanceToday(userId),
      prisma.issue.findMany({
        where: {
          assignedToId: userId,
          buildingId,
        },
        include: {
          flat: { select: { flatNumber: true, floor: true, block: true } },
          reporter: { select: { name: true, phone: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.issue.findMany({
        where: {
          assignedToId: null,
          buildingId,
          status: IssueStatus.OPEN,
        },
        include: {
          flat: { select: { flatNumber: true, floor: true, block: true } },
          reporter: { select: { name: true, phone: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.notice.findMany({
        where: {
          buildingId,
          audience: { in: ['ALL', 'STAFF'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    const activeTasks = assignedIssues.filter(
      (i) => i.status === IssueStatus.OPEN || i.status === IssueStatus.IN_PROGRESS
    );
    const resolvedTasks = assignedIssues.filter(
      (i) => i.status === IssueStatus.RESOLVED || i.status === IssueStatus.CLOSED
    );

    return {
      profile: {
        id: staff.id,
        name: staff.name,
        email: staff.email,
        phone: staff.phone,
        designation: staff.staffProfile.designation,
        assignedShift: staff.staffProfile.assignedShift,
        monthlySalary: Number(staff.staffProfile.monthlySalary),
        joiningDate: staff.staffProfile.joiningDate,
        building: staff.building,
      },
      attendance: attendanceToday,
      tasks: {
        totalAssigned: assignedIssues.length,
        activeCount: activeTasks.length,
        resolvedCount: resolvedTasks.length,
        assigned: assignedIssues.map((i) => ({
          id: i.id,
          title: i.title,
          description: i.description,
          category: i.category,
          priority: i.priority,
          status: i.status,
          resolution: i.resolution,
          resolvedAt: i.resolvedAt,
          rating: i.rating,
          feedback: i.feedback,
          createdAt: i.createdAt,
          flatNumber: i.flat?.flatNumber || 'Common Area',
          reporterName: i.reporter?.name || 'Resident',
          reporterPhone: i.reporter?.phone || null,
        })),
        unassigned: openUnassignedIssues.map((i) => ({
          id: i.id,
          title: i.title,
          description: i.description,
          category: i.category,
          priority: i.priority,
          status: i.status,
          resolution: i.resolution || null,
          resolvedAt: i.resolvedAt || null,
          rating: i.rating,
          feedback: i.feedback,
          createdAt: i.createdAt,
          flatNumber: i.flat?.flatNumber || 'Common Area',
          reporterName: i.reporter?.name || 'Resident',
          reporterPhone: i.reporter?.phone || null,
        })),
      },
      notices: notices.map((n) => ({
        id: n.id,
        title: n.title,
        content: n.content,
        priority: n.priority,
        createdAt: n.createdAt,
      })),
    };
  }

  /**
   * Update maintenance task status and resolution
   */
  async updateTaskStatus(
    userId: string,
    issueId: string,
    input: { status: IssueStatus; resolution?: string },
    ipAddress?: string
  ) {
    const staff = await prisma.user.findUnique({
      where: { id: userId },
      include: { staffProfile: true },
    });

    if (!staff) {
      throw new Error('Staff member not found');
    }

    const issue = await prisma.issue.findUnique({
      where: { id: issueId },
      include: {
        flat: true,
        building: true,
        reporter: { select: { id: true, name: true } },
      },
    });

    if (!issue) {
      throw new Error('Issue not found');
    }

    if (issue.buildingId !== staff.buildingId) {
      throw new Error('Access denied: Issue belongs to another building');
    }

    // Determine resolution timestamp
    const isResolved =
      input.status === IssueStatus.RESOLVED || input.status === IssueStatus.CLOSED;
    const resolvedAt = isResolved ? new Date() : null;

    const updatedIssue = await prisma.issue.update({
      where: { id: issueId },
      data: {
        status: input.status,
        assignedToId: userId, // Ensure task is claimed/assigned to current staff
        resolution: input.resolution?.trim() || issue.resolution,
        resolvedAt: resolvedAt || issue.resolvedAt,
      },
      include: {
        flat: { select: { flatNumber: true } },
      },
    });

    // Notify the reporting resident
    if (issue.reporterId) {
      await prisma.notification.create({
        data: {
          userId: issue.reporterId,
          type: NotificationType.COMPLAINT_UPDATE,
          title: `Update on "${issue.title}": ${input.status}`,
          message: isResolved
            ? `Your complaint regarding "${issue.title}" has been resolved by ${staff.name}.${input.resolution ? ' Note: ' + input.resolution : ''}`
            : `Technician ${staff.name} is now working on your complaint "${issue.title}". Current status: ${input.status}.`,
          metadata: {
            issueId: issue.id,
            status: input.status,
            staffName: staff.name,
          },
        },
      });
    }

    // Notify building admins if resolved
    if (isResolved && staff.buildingId) {
      const adminIds = await getBuildingAdminIds(staff.buildingId);

      for (const adminId of adminIds) {
        await prisma.notification.create({
          data: {
            userId: adminId,
            type: NotificationType.COMPLAINT_UPDATE,
            title: `Issue Resolved: Unit ${issue.flat?.flatNumber || 'Common Area'}`,
            message: `${staff.name} resolved ticket "${issue.title}".`,
            metadata: {
              issueId: issue.id,
              staffId: staff.id,
            },
          },
        });
      }
    }

    // Record audit log
    await recordAuditLog({
      userId,
      action: 'UPDATE_ISSUE_STATUS',
      resource: 'Issue',
      resourceId: issue.id,
      ipAddress,
      metadata: {
        previousStatus: issue.status,
        newStatus: input.status,
        resolution: input.resolution,
      },
    });

    return updatedIssue;
  }
}

export const staffService = new StaffService();
