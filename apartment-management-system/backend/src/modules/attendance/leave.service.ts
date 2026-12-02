/**
 * Leave & Attendance Administration Service (Phase 11 Implementation)
 * Handles employee leave submissions, admin review & approval workflow,
 * automatic calendar attendance integration (ON_LEAVE), and monthly attendance analytics.
 */

import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { LeaveStatus, AttendanceStatus, NotificationType, Role, Shift } from '@prisma/client';
import { ApplyLeaveInput, ReviewLeaveInput } from './leave.validation';
import { assertAdminOwnsBuilding, getBuildingAdminIds } from '../../utils/tenantScope';

export class LeaveService {
  /**
   * Employee applies for leave
   */
  async applyLeave(userId: string, input: ApplyLeaveInput, ipAddress?: string) {
    const startDate = new Date(input.startDate + 'T00:00:00.000Z');
    const endDate = new Date(input.endDate + 'T00:00:00.000Z');

    if (startDate > endDate) {
      throw new Error('Start date cannot be after end date');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        staffProfile: true,
        securityProfile: true,
        building: true,
      },
    });

    if (!user) {
      throw new Error('Employee account not found');
    }

    if (!user.buildingId) {
      throw new Error('Employee is not assigned to any building');
    }

    const leave = await prisma.leave.create({
      data: {
        userId,
        leaveType: input.leaveType,
        startDate,
        endDate,
        reason: input.reason.trim(),
        status: LeaveStatus.PENDING,
      },
    });

    // Notify society admins responsible for this building only
    const adminIds = await getBuildingAdminIds(user.buildingId);

    for (const adminId of adminIds) {
      await prisma.notification.create({
        data: {
          userId: adminId,
          type: NotificationType.NOTICE,
          title: `Leave Applied: ${user.name} (${user.role})`,
          message: `${user.name} applied for ${input.leaveType} leave from ${input.startDate} to ${input.endDate}. Reason: ${input.reason}`,
          metadata: {
            leaveId: leave.id,
            employeeId: user.id,
            role: user.role,
            leaveType: input.leaveType,
          },
        },
      });
    }

    // Record audit log
    await recordAuditLog({
      userId,
      action: 'APPLY_LEAVE',
      resource: 'Leave',
      resourceId: leave.id,
      ipAddress,
      metadata: {
        leaveType: input.leaveType,
        startDate: input.startDate,
        endDate: input.endDate,
        reason: input.reason,
      },
    });

    return leave;
  }

  /**
   * Get employee's own submitted leave applications
   */
  async getMyLeaves(userId: string) {
    return prisma.leave.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get all employee leave applications for an apartment building (Admin only)
   */
  async getBuildingLeaves(adminId: string, buildingId: string, status?: LeaveStatus) {
    await assertAdminOwnsBuilding(adminId, buildingId);

    return prisma.leave.findMany({
      where: {
        user: { buildingId },
        ...(status ? { status } : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            role: true,
            phone: true,
            email: true,
            staffProfile: { select: { designation: true } },
            securityProfile: { select: { badgeNumber: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Admin reviews (Approves / Rejects) an employee leave application
   */
  async reviewLeave(
    adminId: string,
    leaveId: string,
    input: ReviewLeaveInput,
    ipAddress?: string
  ) {
    const leave = await prisma.leave.findUnique({
      where: { id: leaveId },
      include: {
        user: {
          include: {
            staffProfile: true,
            securityProfile: true,
            building: true,
          },
        },
      },
    });

    if (!leave) {
      throw new Error('Leave application not found');
    }

    if (!leave.user.buildingId) {
      throw new Error('Employee is not assigned to any building');
    }
    await assertAdminOwnsBuilding(adminId, leave.user.buildingId);

    if (leave.status !== LeaveStatus.PENDING) {
      throw new Error('This leave request has already been reviewed');
    }

    const updatedLeave = await prisma.leave.update({
      where: { id: leaveId },
      data: {
        status: input.status,
        reviewedBy: adminId,
        reviewNotes: input.reviewNotes?.trim() || null,
      },
    });

    // If APPROVED, atomically register AttendanceStatus.ON_LEAVE for all days in the date range
    if (input.status === LeaveStatus.APPROVED && leave.user.buildingId) {
      const assignedShift =
        leave.user.staffProfile?.assignedShift ||
        leave.user.securityProfile?.assignedShift ||
        Shift.MORNING;

      const curr = new Date(leave.startDate);
      while (curr <= leave.endDate) {
        const dayDate = new Date(curr);
        dayDate.setUTCHours(0, 0, 0, 0);

        await prisma.attendance.upsert({
          where: {
            userId_date: {
              userId: leave.userId,
              date: dayDate,
            },
          },
          update: {
            status: AttendanceStatus.ON_LEAVE,
            notes: `Approved ${leave.leaveType} leave: ${leave.reason}`,
          },
          create: {
            userId: leave.userId,
            buildingId: leave.user.buildingId,
            date: dayDate,
            shift: assignedShift,
            status: AttendanceStatus.ON_LEAVE,
            notes: `Approved ${leave.leaveType} leave: ${leave.reason}`,
          },
        });

        curr.setUTCDate(curr.getUTCDate() + 1);
      }
    }

    // Dispatch in-app notification to the employee
    const startStr = leave.startDate.toISOString().slice(0, 10);
    const endStr = leave.endDate.toISOString().slice(0, 10);

    await prisma.notification.create({
      data: {
        userId: leave.userId,
        type: NotificationType.NOTICE,
        title: `Leave Request ${input.status}: ${leave.leaveType}`,
        message: `Your ${leave.leaveType} leave application from ${startStr} to ${endStr} has been ${input.status.toLowerCase()} by management.${input.reviewNotes ? ' Note: ' + input.reviewNotes : ''}`,
        metadata: {
          leaveId: leave.id,
          status: input.status,
          reviewNotes: input.reviewNotes,
        },
      },
    });

    // Record audit log
    await recordAuditLog({
      userId: adminId,
      action: 'REVIEW_LEAVE',
      resource: 'Leave',
      resourceId: leave.id,
      ipAddress,
      metadata: {
        employeeName: leave.user.name,
        leaveType: leave.leaveType,
        status: input.status,
        reviewNotes: input.reviewNotes,
      },
    });

    return updatedLeave;
  }

  /**
   * Admin: Get monthly attendance & leave analytics for an apartment building
   */
  async getAdminAttendanceOverview(
    adminId: string,
    buildingId: string,
    monthStr?: string
  ) {
    await assertAdminOwnsBuilding(adminId, buildingId);

    const now = new Date();
    let startOfMonth: Date;
    let endOfMonth: Date;
    let currentMonthStr: string;

    if (monthStr && /^\d{4}-\d{2}$/.test(monthStr)) {
      currentMonthStr = monthStr;
      const [yearStr, mStr] = monthStr.split('-');
      const year = parseInt(yearStr, 10);
      const m = parseInt(mStr, 10);
      startOfMonth = new Date(Date.UTC(year, m - 1, 1));
      endOfMonth = new Date(Date.UTC(year, m, 0, 23, 59, 59));
    } else {
      currentMonthStr = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      endOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
    }

    // Fetch employees in building (Staff & Security)
    const employees = await prisma.user.findMany({
      where: {
        buildingId,
        role: { in: [Role.STAFF, Role.SECURITY] },
        isActive: true,
      },
      include: {
        staffProfile: true,
        securityProfile: true,
      },
      orderBy: { name: 'asc' },
    });

    // Fetch all attendance records in building for this month
    const attendanceRecords = await prisma.attendance.findMany({
      where: {
        buildingId,
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
    });

    // Fetch pending leaves count
    const pendingLeaves = await prisma.leave.findMany({
      where: {
        user: { buildingId },
        status: LeaveStatus.PENDING,
      },
      include: {
        user: { select: { id: true, name: true, role: true } },
      },
    });

    // Map metrics per employee
    const employeeAnalytics = employees.map((emp) => {
      const records = attendanceRecords.filter((r) => r.userId === emp.id);
      const daysPresent = records.filter(
        (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE
      ).length;
      const daysLate = records.filter((r) => r.status === AttendanceStatus.LATE).length;
      const daysOnLeave = records.filter((r) => r.status === AttendanceStatus.ON_LEAVE).length;
      const totalHours = records.reduce((acc, r) => acc + (r.totalHours || 0), 0);

      const title =
        emp.role === Role.STAFF
          ? emp.staffProfile?.designation || 'Staff'
          : `Security (${emp.securityProfile?.badgeNumber || 'Officer'})`;

      const assignedShift =
        emp.staffProfile?.assignedShift ||
        emp.securityProfile?.assignedShift ||
        Shift.MORNING;

      const monthlySalary =
        emp.staffProfile?.monthlySalary ||
        emp.securityProfile?.monthlySalary ||
        0;

      return {
        id: emp.id,
        name: emp.name,
        email: emp.email,
        phone: emp.phone,
        role: emp.role,
        title,
        assignedShift,
        monthlySalary: Number(monthlySalary),
        stats: {
          daysPresent,
          daysLate,
          daysOnLeave,
          totalHoursLogged: Math.round(totalHours * 10) / 10,
        },
      };
    });

    return {
      buildingId,
      month: currentMonthStr,
      totalEmployees: employees.length,
      pendingLeavesCount: pendingLeaves.length,
      pendingLeaves: pendingLeaves.map((l) => ({
        id: l.id,
        employeeName: l.user.name,
        role: l.user.role,
        leaveType: l.leaveType,
        startDate: l.startDate,
        endDate: l.endDate,
        reason: l.reason,
        createdAt: l.createdAt,
      })),
      employees: employeeAnalytics,
    };
  }
}

export const leaveService = new LeaveService();
