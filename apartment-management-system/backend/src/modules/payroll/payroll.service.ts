/**
 * Payroll Service (Phase 13 Implementation)
 * Handles monthly staff and security personnel payroll calculations based on
 * calendar attendance and approved leaves, administrative bonus/deduction adjustments,
 * simulated payout disbursements with SALARY_CREDITED notifications, and pay slips.
 */

import {
  Role,
  SalaryStatus,
  AttendanceStatus,
  NotificationType,
} from '@prisma/client';
import prisma from '../../config/prisma';
import { recordAuditLog } from '../../utils/auditLogger';
import {
  GenerateMonthlyPayrollInput,
  AdjustSalaryInput,
  ProcessSalaryPayoutInput,
} from './payroll.validation';
import { assertAdminOwnsBuilding } from '../../utils/tenantScope';

export class PayrollService {
  /**
   * Bulk generate monthly payroll for all active staff and security in a building
   */
  async generateMonthlyPayroll(
    adminId: string,
    input: GenerateMonthlyPayrollInput,
    ipAddress?: string
  ) {
    await assertAdminOwnsBuilding(adminId, input.buildingId);

    const building = await prisma.building.findUnique({
      where: { id: input.buildingId },
    });

    if (!building) {
      throw new Error('Building not found');
    }

    const [yearStr, monthStr] = input.month.split('-');
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10);

    // Number of days in the requested month
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthNum, 0, 23, 59, 59, 999));

    // Fetch all active staff and security assigned to this building
    const employees = await prisma.user.findMany({
      where: {
        buildingId: input.buildingId,
        role: { in: [Role.STAFF, Role.SECURITY] },
        isActive: true,
      },
      include: {
        staffProfile: true,
        securityProfile: true,
      },
      orderBy: { name: 'asc' },
    });

    if (employees.length === 0) {
      throw new Error('No active staff or security personnel found in this building');
    }

    const createdSalaries: any[] = [];
    let updatedCount = 0;
    let skippedPaidCount = 0;

    for (const emp of employees) {
      const baseSalary = emp.staffProfile
        ? Number(emp.staffProfile.monthlySalary)
        : emp.securityProfile
        ? Number(emp.securityProfile.monthlySalary)
        : 0;

      // Query employee attendance logs for that calendar month
      const attendances = await prisma.attendance.findMany({
        where: {
          userId: emp.id,
          date: { gte: startDate, lte: endDate },
        },
      });

      let daysPresent = 0;
      let daysOnLeave = 0;
      let daysHalfDay = 0;
      let daysAbsent = 0;

      for (const att of attendances) {
        if (
          att.status === AttendanceStatus.PRESENT ||
          att.status === AttendanceStatus.LATE
        ) {
          daysPresent++;
        } else if (att.status === AttendanceStatus.ON_LEAVE) {
          daysOnLeave++;
        } else if (att.status === AttendanceStatus.HALF_DAY) {
          daysHalfDay++;
        } else if (att.status === AttendanceStatus.ABSENT) {
          daysAbsent++;
        }
      }

      // Calculate prorated payable salary based on attendance
      // If attendance was logged, compute effective paid days
      // If no attendance records yet (e.g. advance payroll generation), use full base salary
      let calculatedSalary = baseSalary;
      if (attendances.length > 0) {
        const effectivePaidDays =
          daysPresent + daysOnLeave + daysHalfDay * 0.5;
        calculatedSalary =
          Math.round(
            (Math.min(effectivePaidDays, daysInMonth) / daysInMonth) *
              baseSalary *
              100
          ) / 100;
      }

      // Check existing salary record
      const existing = await prisma.salary.findUnique({
        where: {
          userId_month: {
            userId: emp.id,
            month: input.month,
          },
        },
      });

      if (existing) {
        if (existing.status === SalaryStatus.PAID) {
          skippedPaidCount++;
          continue;
        }

        if (input.forceRecalculate || existing.status === SalaryStatus.PENDING) {
          const updated = await prisma.salary.update({
            where: { id: existing.id },
            data: {
              amount: calculatedSalary,
              notes: `Recalculated from attendance: ${daysPresent} days present, ${daysOnLeave} days approved leave, ${daysHalfDay} half days.`,
            },
          });
          createdSalaries.push(updated);
          updatedCount++;
        }
      } else {
        const created = await prisma.salary.create({
          data: {
            userId: emp.id,
            buildingId: input.buildingId,
            month: input.month,
            amount: calculatedSalary,
            status: SalaryStatus.PENDING,
            notes:
              attendances.length > 0
                ? `Generated from attendance: ${daysPresent} days present, ${daysOnLeave} days approved leave, ${daysHalfDay} half days.`
                : 'Initial monthly payroll draft generated.',
          },
        });
        createdSalaries.push(created);
      }
    }

    const totalAmount = createdSalaries.reduce(
      (acc, s) => acc + Number(s.amount),
      0
    );

    await recordAuditLog({
      userId: adminId,
      action: 'GENERATE_PAYROLL',
      resource: 'Salary',
      ipAddress,
      metadata: {
        buildingId: input.buildingId,
        month: input.month,
        employeesProcessed: employees.length,
        salariesGenerated: createdSalaries.length,
        updatedCount,
        skippedPaidCount,
        totalAmount,
      },
    });

    return {
      buildingId: input.buildingId,
      buildingName: building.name,
      month: input.month,
      daysInMonth,
      totalEmployees: employees.length,
      processedCount: createdSalaries.length,
      updatedCount,
      skippedPaidCount,
      totalAmount,
      salaries: createdSalaries,
    };
  }

  /**
   * Admin: Get comprehensive payroll overview and employee roster for a month
   */
  async getAdminPayrollOverview(
    adminId: string,
    buildingId: string,
    month?: string
  ) {
    await assertAdminOwnsBuilding(adminId, buildingId);

    const building = await prisma.building.findUnique({
      where: { id: buildingId },
    });

    if (!building) {
      throw new Error('Building not found');
    }

    const selectedMonth =
      month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
        ? month
        : new Date().toISOString().slice(0, 7);

    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10);
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthNum, 0, 23, 59, 59, 999));

    // Fetch all active staff and security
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
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });

    // Fetch salaries for this month
    const salaries = await prisma.salary.findMany({
      where: {
        buildingId,
        month: selectedMonth,
      },
    });

    const salaryMap = new Map(salaries.map((s) => [s.userId, s]));

    // Fetch all attendances for the building employees this month
    const attendances = await prisma.attendance.findMany({
      where: {
        buildingId,
        date: { gte: startDate, lte: endDate },
      },
    });

    const roster = employees.map((emp) => {
      const baseSalary = emp.staffProfile
        ? Number(emp.staffProfile.monthlySalary)
        : emp.securityProfile
        ? Number(emp.securityProfile.monthlySalary)
        : 0;

      const empAttendances = attendances.filter((a) => a.userId === emp.id);

      let daysPresent = 0;
      let daysOnLeave = 0;
      let daysHalfDay = 0;
      let daysAbsent = 0;
      let totalHoursLogged = 0;

      for (const att of empAttendances) {
        if (
          att.status === AttendanceStatus.PRESENT ||
          att.status === AttendanceStatus.LATE
        ) {
          daysPresent++;
        } else if (att.status === AttendanceStatus.ON_LEAVE) {
          daysOnLeave++;
        } else if (att.status === AttendanceStatus.HALF_DAY) {
          daysHalfDay++;
        } else if (att.status === AttendanceStatus.ABSENT) {
          daysAbsent++;
        }
        totalHoursLogged += att.totalHours || 0;
      }

      const salaryRecord = salaryMap.get(emp.id);

      return {
        userId: emp.id,
        name: emp.name,
        email: emp.email,
        phone: emp.phone,
        role: emp.role,
        designation:
          emp.staffProfile?.designation ||
          (emp.securityProfile ? `Security (${emp.securityProfile.badgeNumber})` : 'Staff'),
        shift:
          emp.staffProfile?.assignedShift ||
          emp.securityProfile?.assignedShift ||
          'MORNING',
        baseMonthlySalary: baseSalary,
        attendanceStats: {
          daysPresent,
          daysOnLeave,
          daysHalfDay,
          daysAbsent,
          totalHoursLogged: Math.round(totalHoursLogged * 10) / 10,
          totalDaysInMonth: daysInMonth,
        },
        salary: salaryRecord
          ? {
              id: salaryRecord.id,
              amount: Number(salaryRecord.amount),
              status: salaryRecord.status,
              paidAt: salaryRecord.paidAt,
              transactionRef: salaryRecord.transactionRef,
              notes: salaryRecord.notes,
              createdAt: salaryRecord.createdAt,
            }
          : null,
      };
    });

    const totalBudget = employees.reduce((acc, emp) => {
      const base = emp.staffProfile
        ? Number(emp.staffProfile.monthlySalary)
        : emp.securityProfile
        ? Number(emp.securityProfile.monthlySalary)
        : 0;
      return acc + base;
    }, 0);

    const totalPayable = salaries.reduce((acc, s) => acc + Number(s.amount), 0);
    const paidSalaries = salaries.filter((s) => s.status === SalaryStatus.PAID);
    const pendingSalaries = salaries.filter((s) => s.status === SalaryStatus.PENDING);

    const totalDisbursed = paidSalaries.reduce(
      (acc, s) => acc + Number(s.amount),
      0
    );
    const totalPending = pendingSalaries.reduce(
      (acc, s) => acc + Number(s.amount),
      0
    );

    return {
      buildingId,
      buildingName: building.name,
      month: selectedMonth,
      daysInMonth,
      metrics: {
        totalBudget,
        totalPayable,
        totalDisbursed,
        totalPending,
        totalEmployees: employees.length,
        salariesGeneratedCount: salaries.length,
        paidCount: paidSalaries.length,
        pendingCount: pendingSalaries.length,
      },
      roster,
    };
  }

  /**
   * Admin: Adjust salary with bonuses or deductions before disbursement
   */
  async adjustSalary(
    adminId: string,
    salaryId: string,
    input: AdjustSalaryInput,
    ipAddress?: string
  ) {
    const salary = await prisma.salary.findUnique({
      where: { id: salaryId },
      include: {
        user: { select: { id: true, name: true, role: true } },
      },
    });

    if (!salary) {
      throw new Error('Salary record not found');
    }

    await assertAdminOwnsBuilding(adminId, salary.buildingId);

    if (salary.status === SalaryStatus.PAID) {
      throw new Error('Cannot adjust a salary that has already been paid and disbursed');
    }

    const adjustmentDetail = [
      input.notes.trim(),
      input.bonus ? `Bonus: Rs. ${input.bonus}` : null,
      input.deductions ? `Deduction: Rs. ${input.deductions}` : null,
    ]
      .filter(Boolean)
      .join(', ');

    const updated = await prisma.salary.update({
      where: { id: salaryId },
      data: {
        amount: input.amount,
        notes: salary.notes
          ? `${salary.notes} [Adjusted: ${adjustmentDetail}]`
          : `[Adjusted: ${adjustmentDetail}]`,
      },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'ADJUST_SALARY',
      resource: 'Salary',
      resourceId: salary.id,
      ipAddress,
      metadata: {
        salaryId: salary.id,
        employeeId: salary.userId,
        employeeName: salary.user.name,
        previousAmount: Number(salary.amount),
        adjustedAmount: input.amount,
        bonus: input.bonus,
        deductions: input.deductions,
        reason: input.notes.trim(),
      },
    });

    return updated;
  }

  /**
   * Admin: Disburse salary payment with simulated banking transaction ref & employee alert
   */
  async processSalaryPayout(
    adminId: string,
    salaryId: string,
    input: ProcessSalaryPayoutInput,
    ipAddress?: string
  ) {
    const salary = await prisma.salary.findUnique({
      where: { id: salaryId },
      include: {
        user: { select: { id: true, name: true, role: true } },
        building: { select: { id: true, name: true, code: true } },
      },
    });

    if (!salary) {
      throw new Error('Salary record not found');
    }

    await assertAdminOwnsBuilding(adminId, salary.buildingId);

    if (salary.status === SalaryStatus.PAID) {
      throw new Error('This salary has already been paid and disbursed');
    }

    const monthClean = salary.month.replace('-', '');
    const transactionRef = `TXN-SAL-${monthClean}-${Date.now().toString().slice(-4)}${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    const paymentMethod = input.paymentMethod || 'BANK_TRANSFER';
    const amountNum = Number(salary.amount);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Mark Salary as PAID
      const updatedSalary = await tx.salary.update({
        where: { id: salary.id },
        data: {
          status: SalaryStatus.PAID,
          paidAt: new Date(),
          transactionRef,
          notes: input.notes?.trim()
            ? salary.notes
              ? `${salary.notes} [Disbursement: ${input.notes.trim()}]`
              : `[Disbursement: ${input.notes.trim()}]`
            : salary.notes,
        },
      });

      // 2. Dispatch in-app notification to employee
      await tx.notification.create({
        data: {
          userId: salary.userId,
          type: NotificationType.SALARY_CREDITED,
          title: `Salary Credited: Rs. ${amountNum.toLocaleString()}`,
          message: `Your salary for ${salary.month} has been processed and credited to your account. Transaction Ref: ${transactionRef}. Payment Method: ${paymentMethod}.`,
          metadata: {
            salaryId: salary.id,
            month: salary.month,
            amount: amountNum,
            transactionRef,
            paymentMethod,
          },
        },
      });

      return updatedSalary;
    });

    await recordAuditLog({
      userId: adminId,
      action: 'SALARY_PAYOUT',
      resource: 'Salary',
      resourceId: salary.id,
      ipAddress,
      metadata: {
        salaryId: salary.id,
        employeeId: salary.userId,
        employeeName: salary.user.name,
        month: salary.month,
        amount: amountNum,
        transactionRef,
        paymentMethod,
      },
    });

    return {
      id: result.id,
      userId: result.userId,
      employeeName: salary.user.name,
      month: result.month,
      amount: Number(result.amount),
      status: result.status,
      paidAt: result.paidAt,
      transactionRef: result.transactionRef,
      paymentMethod,
    };
  }

  /**
   * Employee: Get my monthly pay slips and disbursement history
   */
  async getEmployeeSalaries(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        staffProfile: true,
        securityProfile: true,
        building: { select: { id: true, name: true, code: true } },
      },
    });

    if (!user) {
      throw new Error('Employee profile not found');
    }

    const salaries = await prisma.salary.findMany({
      where: { userId },
      orderBy: { month: 'desc' },
    });

    const baseMonthlySalary = user.staffProfile
      ? Number(user.staffProfile.monthlySalary)
      : user.securityProfile
      ? Number(user.securityProfile.monthlySalary)
      : 0;

    return {
      employee: {
        id: user.id,
        name: user.name,
        role: user.role,
        designation:
          user.staffProfile?.designation ||
          (user.securityProfile ? `Security (${user.securityProfile.badgeNumber})` : 'Staff'),
        shift:
          user.staffProfile?.assignedShift ||
          user.securityProfile?.assignedShift ||
          'MORNING',
        baseMonthlySalary,
        building: user.building,
      },
      salaries: salaries.map((s) => ({
        id: s.id,
        month: s.month,
        amount: Number(s.amount),
        status: s.status,
        paidAt: s.paidAt,
        transactionRef: s.transactionRef,
        notes: s.notes,
        createdAt: s.createdAt,
      })),
    };
  }
}

export const payrollService = new PayrollService();
