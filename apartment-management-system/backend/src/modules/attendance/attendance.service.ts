/**
 * Staff & Security Attendance Service (Phase 9 Implementation)
 * Handles shift punch-in, punch-out, elapsed working hours calculation,
 * monthly attendance history, and audit logging.
 */

import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import { AttendanceStatus, Shift } from '@prisma/client';

export class AttendanceService {
  private getTodayDate(): Date {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    return today;
  }

  /**
   * Get today's attendance punch status and monthly performance summary
   */
  async getMyAttendanceToday(userId: string) {
    const today = this.getTodayDate();

    // 1. Fetch today's record
    const todayAttendance = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId,
          date: today,
        },
      },
    });

    // 2. Fetch monthly attendance metrics (first day of current month to now)
    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const endOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));

    const monthRecords = await prisma.attendance.findMany({
      where: {
        userId,
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
    });

    const daysPresent = monthRecords.filter(
      (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE
    ).length;
    const daysLate = monthRecords.filter((r) => r.status === AttendanceStatus.LATE).length;
    const totalHoursWorked = monthRecords.reduce((acc, r) => acc + (r.totalHours || 0), 0);

    return {
      today: todayAttendance
        ? {
            id: todayAttendance.id,
            date: todayAttendance.date,
            shift: todayAttendance.shift,
            checkIn: todayAttendance.checkIn,
            checkOut: todayAttendance.checkOut,
            totalHours: todayAttendance.totalHours,
            status: todayAttendance.status,
            notes: todayAttendance.notes,
          }
        : null,
      isCheckedIn: todayAttendance !== null && todayAttendance.checkIn !== null,
      isCheckedOut: todayAttendance !== null && todayAttendance.checkOut !== null,
      monthSummary: {
        month: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`,
        daysPresent,
        daysLate,
        totalHoursWorked: Math.round(totalHoursWorked * 10) / 10,
        totalRecordedDays: monthRecords.length,
      },
    };
  }

  /**
   * Check in for the day (Staff or Security)
   */
  async checkIn(userId: string, notes?: string, ipAddress?: string) {
    const today = this.getTodayDate();

    // Verify employee user profile & assigned building
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        staffProfile: true,
        securityProfile: true,
      },
    });

    if (!user) {
      throw new Error('User not found');
    }

    if (!user.buildingId) {
      throw new Error('Employee is not assigned to any building');
    }

    // Check existing attendance for today
    const existing = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId,
          date: today,
        },
      },
    });

    if (existing && existing.checkIn) {
      throw new Error('You have already checked in for today');
    }

    const assignedShift =
      user.staffProfile?.assignedShift ||
      user.securityProfile?.assignedShift ||
      Shift.MORNING;

    const checkInTime = new Date();

    const attendance = await prisma.attendance.upsert({
      where: {
        userId_date: {
          userId,
          date: today,
        },
      },
      update: {
        checkIn: checkInTime,
        status: AttendanceStatus.PRESENT,
        notes: notes || existing?.notes || null,
      },
      create: {
        userId,
        buildingId: user.buildingId,
        date: today,
        shift: assignedShift,
        checkIn: checkInTime,
        status: AttendanceStatus.PRESENT,
        notes: notes || null,
      },
    });

    await recordAuditLog({
      userId,
      action: 'CHECK_IN',
      resource: 'Attendance',
      resourceId: attendance.id,
      ipAddress,
      metadata: {
        shift: assignedShift,
        checkInTime: checkInTime.toISOString(),
      },
    });

    return attendance;
  }

  /**
   * Check out for the day (Staff or Security)
   */
  async checkOut(userId: string, notes?: string, ipAddress?: string) {
    const today = this.getTodayDate();

    const attendance = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId,
          date: today,
        },
      },
    });

    if (!attendance || !attendance.checkIn) {
      throw new Error('Cannot check out without checking in first');
    }

    if (attendance.checkOut) {
      throw new Error('You have already checked out for today');
    }

    const checkOutTime = new Date();
    const durationMs = checkOutTime.getTime() - attendance.checkIn.getTime();
    // Compute hours rounded to 1 decimal place
    const totalHours = Math.max(0.1, Math.round((durationMs / (1000 * 60 * 60)) * 10) / 10);

    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: {
        checkOut: checkOutTime,
        totalHours,
        notes: notes ? `${attendance.notes ? attendance.notes + ' | ' : ''}${notes}` : attendance.notes,
      },
    });

    await recordAuditLog({
      userId,
      action: 'CHECK_OUT',
      resource: 'Attendance',
      resourceId: updated.id,
      ipAddress,
      metadata: {
        checkOutTime: checkOutTime.toISOString(),
        totalHours,
      },
    });

    return updated;
  }

  /**
   * Get historical attendance records
   */
  async getMyAttendanceHistory(userId: string, month?: string) {
    let dateFilter: any = {};

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [yearStr, monthStr] = month.split('-');
      const year = parseInt(yearStr, 10);
      const m = parseInt(monthStr, 10);
      const startOfMonth = new Date(Date.UTC(year, m - 1, 1));
      const endOfMonth = new Date(Date.UTC(year, m, 0, 23, 59, 59));
      dateFilter = {
        gte: startOfMonth,
        lte: endOfMonth,
      };
    }

    const records = await prisma.attendance.findMany({
      where: {
        userId,
        ...(dateFilter.gte ? { date: dateFilter } : {}),
      },
      orderBy: { date: 'desc' },
      take: 31,
    });

    return records.map((r) => ({
      id: r.id,
      date: r.date,
      shift: r.shift,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      totalHours: r.totalHours,
      status: r.status,
      notes: r.notes,
    }));
  }
}

export const attendanceService = new AttendanceService();
