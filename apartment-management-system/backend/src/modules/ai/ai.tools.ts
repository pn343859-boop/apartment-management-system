/**
 * AI Tool Definitions & Authorized Handlers for ApartAI
 * Maps Google Gemini Function Declarations to real PostgreSQL / Prisma queries
 * with strict RBAC, building isolation, and data sanitation.
 */

import { FunctionDeclaration, SchemaType } from '@google/generative-ai';
import { AuthUserPayload } from '../../@types/express';
import prisma from '../../config/prisma';
import { Role, IssueStatus, ChargeStatus, BookingStatus, NoticeAudience, LeaveType, LeaveStatus } from '@prisma/client';
import {
  assertBuildingAccess,
  getAdminBuildingIds,
  resolveAdminBuildingId,
} from '../../utils/tenantScope';

async function resolveScopedBuildingFilter(
  user: AuthUserPayload,
  requestedBuildingId?: string
): Promise<{ singleBuildingId: string | null; buildingFilter: any }> {
  if (requestedBuildingId) {
    await assertBuildingAccess(user, requestedBuildingId);
    return { singleBuildingId: requestedBuildingId, buildingFilter: requestedBuildingId };
  }

  if (user.role === Role.ADMIN) {
    const ownedIds = await getAdminBuildingIds(user);
    return {
      singleBuildingId: user.buildingId || ownedIds[0] || null,
      buildingFilter: { in: ownedIds },
    };
  }

  if (!user.buildingId) {
    throw new Error('Access denied: No building assigned to your account.');
  }

  return { singleBuildingId: user.buildingId, buildingFilter: user.buildingId };
}

export interface AIToolExecutionContext {
  user: AuthUserPayload;
}

/**
 * 1. Gemini Function Declarations for Tool Calling
 */
export const aiToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'get_buildings',
    description: 'Get list of society buildings managed by admin or accessible to the current user.',
  },
  {
    name: 'get_building_summary',
    description: 'Get comprehensive operational summary of a building: total flats, occupied units, active residents, staff count, open maintenance complaints, and active notices.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        buildingId: {
          type: SchemaType.STRING,
          description: 'Unique building ID (optional if user belongs to only one building)',
        },
      },
    },
  },
  {
    name: 'get_residents',
    description: 'List residents in a building with unit numbers, names, and contact details. Admin only.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID filter',
        },
      },
    },
  },
  {
    name: 'get_flat_details',
    description: 'Get specific flat details including floor, block, BHK type, area, assigned residents, and current balance dues.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        flatNumber: {
          type: SchemaType.STRING,
          description: 'Flat unit number, e.g. "101", "A-101"',
        },
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID',
        },
      },
      required: ['flatNumber'],
    },
  },
  {
    name: 'get_pending_payments',
    description: 'Get list of pending or overdue maintenance charges and bills. Admin gets building-wide dues; residents get only their own unit dues.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID (optional)',
        },
      },
    },
  },
  {
    name: 'get_payment_history',
    description: 'Get recent payment transaction receipts and dates. Admin can view building history; residents view their own payments.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        limit: {
          type: SchemaType.INTEGER,
          description: 'Maximum number of payment records to retrieve (default 10)',
        },
      },
    },
  },
  {
    name: 'get_monthly_collection',
    description: 'Get financial collection summary for a given month: total billed amount, total payments collected, collection rate percentage, and outstanding arrears. Admin only.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        month: {
          type: SchemaType.STRING,
          description: 'Month in YYYY-MM format, e.g. "2026-09". If omitted, defaults to current month.',
        },
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID filter',
        },
      },
    },
  },
  {
    name: 'get_attendance',
    description: 'Get staff and security officer duty attendance records, check-in/out times, and logged hours. Admin gets all; staff/security get own records.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        date: {
          type: SchemaType.STRING,
          description: 'Date in YYYY-MM-DD format (defaults to today)',
        },
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID filter',
        },
      },
    },
  },
  {
    name: 'get_staff_salary',
    description: 'Get staff and security salary disbursement status, base salary, and net pay. Admin only.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        month: {
          type: SchemaType.STRING,
          description: 'Month in YYYY-MM format, e.g. "2026-09"',
        },
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID filter',
        },
      },
    },
  },
  {
    name: 'get_visitors',
    description: 'Get visitors currently on society premises or visitor log for a specific date. Security & Admin get all; residents get only visitors to their unit.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        date: {
          type: SchemaType.STRING,
          description: 'Date in YYYY-MM-DD format (defaults to today)',
        },
        activeOnly: {
          type: SchemaType.BOOLEAN,
          description: 'If true, returns only visitors currently inside the premises',
        },
      },
    },
  },
  {
    name: 'get_deliveries',
    description: 'Get courier packages and parcel deliveries held at security gate or collected. Security & Admin get all; residents get only packages for their unit.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        status: {
          type: SchemaType.STRING,
          description: '"GATE" for pending packages at gate; "COLLECTED" for handed over packages; or "ALL"',
        },
      },
    },
  },
  {
    name: 'get_open_issues',
    description: 'Get maintenance complaints and helpdesk tickets. Admin gets all building tickets; residents get their flat tickets; staff get assigned tickets.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID filter',
        },
        category: {
          type: SchemaType.STRING,
          description: 'Filter by category (PLUMBING, ELECTRICAL, LIFT, CLEANING, SECURITY, OTHER)',
        },
      },
    },
  },
  {
    name: 'get_notices',
    description: 'Get published society notices, circulars, emergency broadcasts, and check if caller or society members have acknowledged them.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID filter',
        },
      },
    },
  },
  {
    name: 'get_facilities',
    description: 'Get list of society amenities (Clubhouse, Party Hall, Swimming Pool, Tennis Court, Gym, etc.) with operating hours, capacities, and rental fees.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        buildingId: {
          type: SchemaType.STRING,
          description: 'Building ID filter',
        },
      },
    },
  },
  {
    name: 'get_facility_bookings',
    description: 'Get schedule of facility reservations for a specific amenity and date.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        facilityName: {
          type: SchemaType.STRING,
          description: 'Name or type of amenity (e.g. "Clubhouse", "Party Hall")',
        },
        date: {
          type: SchemaType.STRING,
          description: 'Date in YYYY-MM-DD format (defaults to today)',
        },
      },
    },
  },
  {
    name: 'get_my_profile',
    description: 'Get the caller\'s authenticated profile details (name, email, role, phone, assigned flat, badge, or shift).',
  },
  {
    name: 'get_my_dues',
    description: 'Get resident\'s personal maintenance charges, overdue amounts, and total outstanding balance. Resident only.',
  },
  {
    name: 'get_leaves',
    description: 'Query staff and employee leave applications, leave status (APPROVED, PENDING, REJECTED), leave type (SICK, CASUAL, EMERGENCY), leave dates, and supervisor review notes. Admin can view all society leaves; Staff and Security can query their personal leave status (e.g. check if sick leave on 29 is approved).',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        status: {
          type: SchemaType.STRING,
          description: 'Optional filter by status: PENDING, APPROVED, REJECTED, CANCELLED',
        },
        leaveType: {
          type: SchemaType.STRING,
          description: 'Optional filter by leave type: SICK, CASUAL, EMERGENCY, UNPAID',
        },
      },
    },
  },
];

/**
 * 2. Authorized Tool Execution Engine with Strict RBAC
 */
export async function executeAITool(
  name: string,
  args: any = {},
  context: AIToolExecutionContext
): Promise<any> {
  const { user } = context;

  switch (name) {
    // ----------------------------------------------------
    // 1. get_buildings
    // ----------------------------------------------------
    case 'get_buildings': {
      if (user.role === Role.ADMIN) {
        const ownedIds = await getAdminBuildingIds(user);
        const buildings = await prisma.building.findMany({
          where: { id: { in: ownedIds } },
          select: {
            id: true,
            name: true,
            code: true,
            city: true,
            address: true,
            _count: { select: { flats: true, users: true } },
          },
          orderBy: { code: 'asc' },
        });
        return {
          total: buildings.length,
          buildings: buildings.map((b) => ({
            id: b.id,
            name: b.name,
            code: b.code,
            city: b.city,
            address: b.address,
            flatsCount: b._count.flats,
            usersCount: b._count.users,
          })),
        };
      }

      if (user.buildingId) {
        const building = await prisma.building.findUnique({
          where: { id: user.buildingId },
          select: { id: true, name: true, code: true, city: true, address: true },
        });
        return building ? { total: 1, buildings: [building] } : { total: 0, buildings: [] };
      }

      return { total: 0, buildings: [] };
    }

    // ----------------------------------------------------
    // 2. get_building_summary
    // ----------------------------------------------------
    case 'get_building_summary': {
      const bId =
        args.buildingId ||
        (user.role === Role.ADMIN ? await resolveAdminBuildingId(user) : user.buildingId);
      if (!bId) {
        throw new Error('Building ID is required.');
      }

      await assertBuildingAccess(user, bId);

      const building = await prisma.building.findUnique({
        where: { id: bId },
        include: {
          _count: {
            select: {
              flats: true,
              users: true,
              issues: true,
              facilities: true,
              notices: true,
            },
          },
        },
      });

      if (!building) {
        throw new Error('Building not found.');
      }

      // Compute occupied flats & open issues count
      const [occupiedFlats, openIssues, pendingChargesCount] = await Promise.all([
        prisma.flat.count({
          where: {
            buildingId: bId,
            residents: { some: {} },
          },
        }),
        prisma.issue.count({
          where: {
            buildingId: bId,
            status: { in: [IssueStatus.OPEN, IssueStatus.IN_PROGRESS] },
          },
        }),
        prisma.charge.count({
          where: {
            buildingId: bId,
            status: { in: [ChargeStatus.PENDING, ChargeStatus.OVERDUE] },
          },
        }),
      ]);

      return {
        id: building.id,
        name: building.name,
        code: building.code,
        city: building.city,
        totalFlats: building._count.flats,
        occupiedFlats,
        vacantFlats: building._count.flats - occupiedFlats,
        totalUsers: building._count.users,
        openMaintenanceIssues: openIssues,
        pendingChargeItems: pendingChargesCount,
        facilitiesCount: building._count.facilities,
        noticesCount: building._count.notices,
      };
    }

    // ----------------------------------------------------
    // 3. get_residents
    // ----------------------------------------------------
    case 'get_residents': {
      if (user.role !== Role.ADMIN) {
        throw new Error('Access denied: Only society administrators can view resident directories.');
      }

      const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);
      const residents = await prisma.residentProfile.findMany({
        where: { flat: { buildingId: buildingFilter } },
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
          flat: { select: { flatNumber: true, floor: true, block: true } },
        },
        take: 50,
      });

      return {
        count: residents.length,
        residents: residents.map((r) => ({
          name: r.user.name,
          email: r.user.email,
          phone: r.user.phone || 'N/A',
          unit: r.flat.flatNumber,
          floor: r.flat.floor,
          block: r.flat.block || 'Main',
          isPrimaryOwner: r.isPrimaryOwner,
        })),
      };
    }

    // ----------------------------------------------------
    // 4. get_flat_details
    // ----------------------------------------------------
    case 'get_flat_details': {
      const { flatNumber } = args;
      const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);

      const flat = await prisma.flat.findFirst({
        where: {
          flatNumber: String(flatNumber),
          buildingId: buildingFilter,
        },
        include: {
          building: { select: { name: true, code: true } },
          residents: {
            include: {
              user: { select: { id: true, name: true, email: true, phone: true } },
            },
          },
          charges: {
            where: { status: { in: [ChargeStatus.PENDING, ChargeStatus.OVERDUE] } },
          },
        },
      });

      if (!flat) {
        throw new Error(`Flat ${flatNumber} not found.`);
      }

      // Check authorization
      const isAssignedResident = flat.residents.some((r) => r.user.id === user.userId);
      if (user.role !== Role.ADMIN && !isAssignedResident) {
        throw new Error(`Access denied: You are not authorized to view private details of flat ${flatNumber}.`);
      }

      const totalPendingBalance = flat.charges.reduce((sum, c) => sum + Number(c.amount), 0);

      return {
        unit: flat.flatNumber,
        floor: flat.floor,
        block: flat.block || 'Main',
        bhkType: flat.bhkType || '2BHK',
        areaSqFt: flat.areaSqFt,
        building: flat.building.name,
        residents: flat.residents.map((r) => ({
          name: r.user.name,
          email: r.user.email,
          phone: r.user.phone || 'N/A',
          isPrimaryOwner: r.isPrimaryOwner,
        })),
        pendingBalance: totalPendingBalance,
        unpaidChargeCount: flat.charges.length,
      };
    }

    // ----------------------------------------------------
    // 5. get_pending_payments
    // ----------------------------------------------------
    case 'get_pending_payments': {
      if (user.role === Role.RESIDENT) {
        // Resident gets only their own flat's dues
        const charges = await prisma.charge.findMany({
          where: {
            status: { in: [ChargeStatus.PENDING, ChargeStatus.OVERDUE] },
            flat: {
              residents: { some: { userId: user.userId } },
            },
          },
          include: { flat: { select: { flatNumber: true } } },
          orderBy: { dueDate: 'asc' },
        });

        const totalBalance = charges.reduce((sum, c) => sum + Number(c.amount), 0);
        return {
          scope: 'MY_FLAT',
          totalPendingBalance: totalBalance,
          chargesCount: charges.length,
          charges: charges.map((c) => ({
            id: c.id,
            title: c.title,
            type: c.type,
            amount: Number(c.amount),
            dueDate: c.dueDate.toISOString().slice(0, 10),
            status: c.status,
            unit: c.flat.flatNumber,
          })),
        };
      }

      if (user.role === Role.ADMIN) {
        const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);
        const charges = await prisma.charge.findMany({
          where: {
            status: { in: [ChargeStatus.PENDING, ChargeStatus.OVERDUE] },
            buildingId: buildingFilter,
          },
          include: { flat: { select: { flatNumber: true } } },
          orderBy: { dueDate: 'asc' },
          take: 50,
        });

        const totalPendingBalance = charges.reduce((sum, c) => sum + Number(c.amount), 0);
        return {
          scope: 'BUILDING_WIDE',
          totalPendingBalance,
          count: charges.length,
          charges: charges.map((c) => ({
            id: c.id,
            unit: c.flat.flatNumber,
            title: c.title,
            type: c.type,
            amount: Number(c.amount),
            dueDate: c.dueDate.toISOString().slice(0, 10),
            status: c.status,
          })),
        };
      }

      throw new Error('Access denied: Staff and security personnel cannot view resident billing records.');
    }

    // ----------------------------------------------------
    // 6. get_payment_history
    // ----------------------------------------------------
    case 'get_payment_history': {
      const limit = Number(args.limit) || 10;

      if (user.role === Role.RESIDENT) {
        const payments = await prisma.payment.findMany({
          where: { userId: user.userId },
          include: { charge: { select: { title: true, type: true } } },
          orderBy: { paidAt: 'desc' },
          take: limit,
        });

        return {
          total: payments.length,
          payments: payments.map((p) => ({
            id: p.id,
            chargeTitle: p.charge.title,
            amount: Number(p.amountPaid),
            method: p.paymentMethod,
            status: p.status,
            paidAt: p.paidAt ? p.paidAt.toISOString().slice(0, 10) : 'N/A',
            transactionRef: p.transactionRef,
          })),
        };
      }

      if (user.role === Role.ADMIN) {
        const { buildingFilter } = await resolveScopedBuildingFilter(user);
        const payments = await prisma.payment.findMany({
          where: { charge: { buildingId: buildingFilter } },
          include: {
            charge: { select: { title: true, flat: { select: { flatNumber: true } } } },
            user: { select: { name: true } },
          },
          orderBy: { paidAt: 'desc' },
          take: limit,
        });

        return {
          total: payments.length,
          payments: payments.map((p) => ({
            id: p.id,
            residentName: p.user.name,
            unit: p.charge.flat.flatNumber,
            chargeTitle: p.charge.title,
            amount: Number(p.amountPaid),
            method: p.paymentMethod,
            status: p.status,
            paidAt: p.paidAt ? p.paidAt.toISOString().slice(0, 10) : 'N/A',
            transactionRef: p.transactionRef,
          })),
        };
      }

      throw new Error('Unauthorized to view payment transaction histories.');
    }

    // ----------------------------------------------------
    // 7. get_monthly_collection
    // ----------------------------------------------------
    case 'get_monthly_collection': {
      if (user.role !== Role.ADMIN) {
        throw new Error('Access denied: Financial revenue summaries are restricted to administrators.');
      }

      const { singleBuildingId, buildingFilter } = await resolveScopedBuildingFilter(
        user,
        args.buildingId
      );
      const targetMonth = args.month || new Date().toISOString().slice(0, 7); // e.g. "2026-09"

      const startOfMonth = new Date(`${targetMonth}-01T00:00:00.000Z`);
      const nextMonthDate = new Date(startOfMonth.getFullYear(), startOfMonth.getMonth() + 1, 1);

      const [payments, chargesBilled] = await Promise.all([
        prisma.payment.findMany({
          where: {
            status: 'SUCCESS',
            paidAt: { gte: startOfMonth, lt: nextMonthDate },
            charge: { buildingId: buildingFilter },
          },
          select: { amountPaid: true },
        }),
        prisma.charge.findMany({
          where: {
            dueDate: { gte: startOfMonth, lt: nextMonthDate },
            buildingId: buildingFilter,
          },
          select: { amount: true, status: true },
        }),
      ]);

      const totalCollected = payments.reduce((sum, p) => sum + Number(p.amountPaid), 0);
      const totalBilled = chargesBilled.reduce((sum, c) => sum + Number(c.amount), 0);
      const overdueBilled = chargesBilled
        .filter((c) => c.status === ChargeStatus.OVERDUE || c.status === ChargeStatus.PENDING)
        .reduce((sum, c) => sum + Number(c.amount), 0);

      const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 100;

      return {
        month: targetMonth,
        buildingId: singleBuildingId || 'OWNED_BUILDINGS',
        totalCollectedAmount: totalCollected,
        totalBilledAmount: totalBilled,
        unpaidOrOverdueAmount: overdueBilled,
        collectionRatePercent: `${collectionRate}%`,
        transactionsCount: payments.length,
      };
    }

    // ----------------------------------------------------
    // 8. get_attendance
    // ----------------------------------------------------
    case 'get_attendance': {
      const targetDate = args.date || new Date().toISOString().slice(0, 10);
      const startOfDay = new Date(`${targetDate}T00:00:00.000Z`);
      const endOfDay = new Date(`${targetDate}T23:59:59.999Z`);

      if (user.role === Role.ADMIN) {
        const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);
        const records = await prisma.attendance.findMany({
          where: {
            date: { gte: startOfDay, lte: endOfDay },
            buildingId: buildingFilter,
          },
          include: {
            user: { select: { name: true, role: true } },
          },
        });

        return {
          date: targetDate,
          totalPunched: records.length,
          attendance: records.map((r) => ({
            name: r.user.name,
            role: r.user.role,
            shift: r.shift,
            checkIn: r.checkIn ? r.checkIn.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A',
            checkOut: r.checkOut ? r.checkOut.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'In Progress',
            totalHours: r.totalHours ? Number(r.totalHours) : 0,
            status: r.status,
          })),
        };
      }

      if (user.role === Role.STAFF || user.role === Role.SECURITY) {
        const records = await prisma.attendance.findMany({
          where: { userId: user.userId },
          orderBy: { date: 'desc' },
          take: 7,
        });

        return {
          scope: 'MY_ATTENDANCE',
          recentRecords: records.map((r) => ({
            date: r.date.toISOString().slice(0, 10),
            shift: r.shift,
            checkIn: r.checkIn ? r.checkIn.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A',
            checkOut: r.checkOut ? r.checkOut.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'In Progress',
            totalHours: r.totalHours ? Number(r.totalHours) : 0,
            status: r.status,
          })),
        };
      }

      throw new Error('Residents cannot query staff attendance logs.');
    }

    // ----------------------------------------------------
    // 9. get_staff_salary
    // ----------------------------------------------------
    case 'get_staff_salary': {
      if (user.role === Role.RESIDENT) {
        throw new Error('Access denied: Residents cannot query employee compensation.');
      }

      const targetMonth = args.month || new Date().toISOString().slice(0, 7);

      if (user.role === Role.STAFF || user.role === Role.SECURITY) {
        const mySalaries = await prisma.salary.findMany({
          where: {
            userId: user.userId,
            ...(args.month ? { month: targetMonth } : {}),
          },
          orderBy: { month: 'desc' },
          take: 6,
        });

        return {
          scope: 'MY_SALARY_RECORD',
          salaries: mySalaries.map((s) => ({
            month: s.month,
            netAmount: Number(s.amount),
            status: s.status,
            paidAt: s.paidAt ? s.paidAt.toISOString().slice(0, 10) : 'Pending Disbursal',
            transactionRef: s.transactionRef || 'N/A',
          })),
        };
      }

      const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);

      const salaries = await prisma.salary.findMany({
        where: {
          month: targetMonth,
          buildingId: buildingFilter,
        },
        include: {
          user: {
            select: {
              name: true,
              role: true,
              staffProfile: { select: { designation: true } },
              securityProfile: { select: { badgeNumber: true, agencyName: true } },
            },
          },
        },
      });

      const totalDisbursed = salaries.reduce((sum, s) => sum + Number(s.amount), 0);

      return {
        month: targetMonth,
        totalStaffSalaries: salaries.length,
        totalPayrollDisbursed: totalDisbursed,
        salaries: salaries.map((s) => ({
          employeeName: s.user.name,
          role: s.user.role,
          designation: s.user.staffProfile?.designation || s.user.securityProfile?.agencyName || 'Staff',
          netAmount: Number(s.amount),
          status: s.status,
          paidAt: s.paidAt ? s.paidAt.toISOString().slice(0, 10) : 'Pending',
          transactionRef: s.transactionRef || 'N/A',
        })),
      };
    }

    // ----------------------------------------------------
    // 10. get_visitors
    // ----------------------------------------------------
    case 'get_visitors': {
      const activeOnly = Boolean(args.activeOnly);
      const targetDate = args.date || new Date().toISOString().slice(0, 10);
      const startOfDay = new Date(`${targetDate}T00:00:00.000Z`);
      const endOfDay = new Date(`${targetDate}T23:59:59.999Z`);

      if (user.role === Role.ADMIN || user.role === Role.SECURITY) {
        const { buildingFilter } = await resolveScopedBuildingFilter(user);
        const visitors = await prisma.visitor.findMany({
          where: {
            ...(activeOnly ? { status: 'CHECKED_IN' } : { entryTime: { gte: startOfDay, lte: endOfDay } }),
            buildingId: buildingFilter,
          },
          include: { flat: { select: { flatNumber: true } } },
          orderBy: { entryTime: 'desc' },
          take: 30,
        });

        return {
          count: visitors.length,
          visitors: visitors.map((v) => ({
            visitorName: v.name,
            destinationUnit: v.flat.flatNumber,
            purpose: v.purpose,
            vehicleNo: v.vehicleNo || 'None',
            entryTime: v.entryTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: v.status,
          })),
        };
      }

      if (user.role === Role.RESIDENT) {
        const visitors = await prisma.visitor.findMany({
          where: {
            flat: { residents: { some: { userId: user.userId } } },
            ...(activeOnly ? { status: 'CHECKED_IN' } : { entryTime: { gte: startOfDay, lte: endOfDay } }),
          },
          include: { flat: { select: { flatNumber: true } } },
          orderBy: { entryTime: 'desc' },
          take: 10,
        });

        return {
          scope: 'MY_VISITORS',
          count: visitors.length,
          visitors: visitors.map((v) => ({
            visitorName: v.name,
            purpose: v.purpose,
            entryTime: v.entryTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: v.status,
          })),
        };
      }

      throw new Error('Staff are not authorized to view gate visitor entries.');
    }

    // ----------------------------------------------------
    // 11. get_deliveries
    // ----------------------------------------------------
    case 'get_deliveries': {
      const statusFilter = args.status === 'COLLECTED' ? 'COLLECTED_BY_RESIDENT' : 'RECEIVED_AT_GATE';

      if (user.role === Role.ADMIN || user.role === Role.SECURITY) {
        const { buildingFilter } = await resolveScopedBuildingFilter(user);
        const deliveries = await prisma.delivery.findMany({
          where: {
            ...(args.status !== 'ALL' ? { status: statusFilter } : {}),
            buildingId: buildingFilter,
          },
          include: { flat: { select: { flatNumber: true } } },
          orderBy: { receivedAtGate: 'desc' },
          take: 30,
        });

        return {
          count: deliveries.length,
          deliveries: deliveries.map((d) => ({
            company: d.company,
            unit: d.flat.flatNumber,
            trackingNo: d.trackingNo || 'N/A',
            receivedAt: d.receivedAtGate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: d.status,
          })),
        };
      }

      if (user.role === Role.RESIDENT) {
        const deliveries = await prisma.delivery.findMany({
          where: {
            flat: { residents: { some: { userId: user.userId } } },
            ...(args.status !== 'ALL' ? { status: statusFilter } : {}),
          },
          orderBy: { receivedAtGate: 'desc' },
          take: 10,
        });

        return {
          scope: 'MY_PACKAGES',
          count: deliveries.length,
          deliveries: deliveries.map((d) => ({
            company: d.company,
            trackingNo: d.trackingNo || 'N/A',
            receivedAt: d.receivedAtGate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            status: d.status,
          })),
        };
      }

      throw new Error('Staff are not authorized to view package logs.');
    }

    // ----------------------------------------------------
    // 12. get_open_issues
    // ----------------------------------------------------
    case 'get_open_issues': {
      if (user.role === Role.ADMIN) {
        const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);
        const issues = await prisma.issue.findMany({
          where: {
            status: { in: [IssueStatus.OPEN, IssueStatus.IN_PROGRESS] },
            buildingId: buildingFilter,
            ...(args.category ? { category: args.category } : {}),
          },
          include: {
            flat: { select: { flatNumber: true } },
            assignedTo: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        });

        return {
          openIssuesCount: issues.length,
          issues: issues.map((i) => ({
            id: i.id,
            title: i.title,
            category: i.category,
            priority: i.priority,
            unit: i.flat?.flatNumber || 'Common Area',
            status: i.status,
            assignedTo: i.assignedTo?.name || 'Unassigned',
            createdDate: i.createdAt.toISOString().slice(0, 10),
          })),
        };
      }

      if (user.role === Role.RESIDENT) {
        const issues = await prisma.issue.findMany({
          where: { reporterId: user.userId },
          orderBy: { createdAt: 'desc' },
          take: 10,
        });

        return {
          scope: 'MY_COMPLAINTS',
          count: issues.length,
          issues: issues.map((i) => ({
            id: i.id,
            title: i.title,
            category: i.category,
            priority: i.priority,
            status: i.status,
            createdDate: i.createdAt.toISOString().slice(0, 10),
            resolution: i.resolution || 'Pending resolution',
          })),
        };
      }

      if (user.role === Role.STAFF) {
        const issues = await prisma.issue.findMany({
          where: {
            assignedToId: user.userId,
            status: { in: [IssueStatus.OPEN, IssueStatus.IN_PROGRESS] },
          },
          include: { flat: { select: { flatNumber: true } } },
          orderBy: { priority: 'desc' },
        });

        return {
          scope: 'ASSIGNED_WORK_ORDERS',
          count: issues.length,
          issues: issues.map((i) => ({
            id: i.id,
            title: i.title,
            category: i.category,
            priority: i.priority,
            unit: i.flat?.flatNumber || 'Common Area',
            status: i.status,
          })),
        };
      }

      return { count: 0, issues: [] };
    }

    // ----------------------------------------------------
    // 13. get_notices
    // ----------------------------------------------------
    case 'get_notices': {
      const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);

      const allowedAudiences: NoticeAudience[] =
        user.role === Role.ADMIN
          ? [NoticeAudience.ALL, NoticeAudience.RESIDENTS, NoticeAudience.STAFF, NoticeAudience.SECURITY]
          : user.role === Role.RESIDENT
          ? [NoticeAudience.ALL, NoticeAudience.RESIDENTS]
          : user.role === Role.STAFF
          ? [NoticeAudience.ALL, NoticeAudience.STAFF]
          : [NoticeAudience.ALL, NoticeAudience.SECURITY];

      const notices = await prisma.notice.findMany({
        where: {
          buildingId: buildingFilter,
          audience: { in: allowedAudiences },
        },
        include: {
          acknowledgments: {
            select: {
              userId: true,
              readAt: true,
              user: { select: { name: true, role: true } },
            },
          },
        },
        orderBy: [{ isEmergency: 'desc' }, { isPinned: 'desc' }, { createdAt: 'desc' }],
        take: 10,
      });

      return {
        count: notices.length,
        notices: notices.map((n) => {
          const userAck = n.acknowledgments.find((a) => a.userId === user.userId);
          return {
            id: n.id,
            title: n.title,
            category: n.category,
            isEmergency: n.isEmergency,
            isPinned: n.isPinned,
            date: n.createdAt.toISOString().slice(0, 10),
            content: n.content,
            isAcknowledgedByMe: Boolean(userAck),
            myAcknowledgedAt: userAck ? userAck.readAt.toISOString().slice(0, 19).replace('T', ' ') : 'Not yet acknowledged',
            totalAcknowledgments: n.acknowledgments.length,
            ...(user.role === Role.ADMIN
              ? { acknowledgedByList: n.acknowledgments.map((a) => `${a.user.name} (${a.user.role})`) }
              : {}),
          };
        }),
      };
    }

    // ----------------------------------------------------
    // 14. get_facilities
    // ----------------------------------------------------
    case 'get_facilities': {
      const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);
      const facilities = await prisma.facility.findMany({
        where: {
          isActive: true,
          buildingId: buildingFilter,
        },
        orderBy: { name: 'asc' },
      });

      return {
        totalFacilities: facilities.length,
        facilities: facilities.map((f) => ({
          name: f.name,
          type: f.type,
          capacity: f.capacity,
          hours: `${f.opensAt} - ${f.closesAt}`,
          bookingFee: Number(f.bookingFee),
          deposit: Number(f.depositAmount),
          requiresAdminApproval: f.requiresApproval,
          advanceBookingDays: f.maxAdvanceDays,
        })),
      };
    }

    // ----------------------------------------------------
    // 15. get_facility_bookings
    // ----------------------------------------------------
    case 'get_facility_bookings': {
      const targetDate = args.date || new Date().toISOString().slice(0, 10);
      const startOfDay = new Date(`${targetDate}T00:00:00.000Z`);
      const endOfDay = new Date(`${targetDate}T23:59:59.999Z`);
      const { buildingFilter } = await resolveScopedBuildingFilter(user);

      const bookings = await prisma.booking.findMany({
        where: {
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_APPROVAL] },
          startTime: { lte: endOfDay },
          endTime: { gte: startOfDay },
          buildingId: buildingFilter,
          ...(args.facilityName ? { facility: { name: { contains: args.facilityName, mode: 'insensitive' } } } : {}),
        },
        include: {
          facility: { select: { name: true, type: true } },
          flat: { select: { flatNumber: true } },
          user: { select: { name: true, phone: true } },
        },
        orderBy: { startTime: 'asc' },
      });

      if (user.role === Role.ADMIN || user.role === Role.SECURITY) {
        return {
          date: targetDate,
          count: bookings.length,
          events: bookings.map((b) => ({
            facility: b.facility.name,
            type: b.facility.type,
            unit: b.flat.flatNumber,
            residentName: b.user.name,
            time: `${b.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${b.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            guestsCount: b.guestsCount || 'Standard',
            status: b.status,
            purpose: b.purpose || 'Community Gathering',
          })),
        };
      }

      // Resident sees sanitized time slots to check availability
      return {
        date: targetDate,
        reservedSlots: bookings.map((b) => ({
          facility: b.facility.name,
          time: `${b.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${b.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          status: b.status,
        })),
      };
    }

    // ----------------------------------------------------
    // 16. get_my_profile
    // ----------------------------------------------------
    case 'get_my_profile': {
      const userProfile = await prisma.user.findUnique({
        where: { id: user.userId },
        include: {
          building: { select: { name: true, code: true } },
          ownedBuildings: { select: { name: true, code: true }, orderBy: { code: 'asc' }, take: 1 },
          residentProfile: {
            include: { flat: { select: { flatNumber: true, floor: true, block: true } } },
          },
          staffProfile: { select: { designation: true, assignedShift: true } },
          securityProfile: { select: { badgeNumber: true, agencyName: true, assignedShift: true } },
        },
      });

      if (!userProfile) {
        throw new Error('User profile not found.');
      }

      return {
        name: userProfile.name,
        email: userProfile.email,
        role: userProfile.role,
        phone: userProfile.phone || 'N/A',
        buildingName:
          userProfile.building?.name || userProfile.ownedBuildings[0]?.name || 'Headquarters',
        assignedUnit: userProfile.residentProfile?.flat.flatNumber || null,
        designation: userProfile.staffProfile?.designation || null,
        securityBadge: userProfile.securityProfile?.badgeNumber || null,
        shift: userProfile.staffProfile?.assignedShift || userProfile.securityProfile?.assignedShift || null,
      };
    }

    // ----------------------------------------------------
    // 17. get_my_dues
    // ----------------------------------------------------
    case 'get_my_dues': {
      if (user.role !== Role.RESIDENT) {
        throw new Error('Only residents have personal apartment dues.');
      }

      const charges = await prisma.charge.findMany({
        where: {
          status: { in: [ChargeStatus.PENDING, ChargeStatus.OVERDUE] },
          flat: { residents: { some: { userId: user.userId } } },
        },
        include: { flat: { select: { flatNumber: true } } },
        orderBy: { dueDate: 'asc' },
      });

      const totalBalance = charges.reduce((sum, c) => sum + Number(c.amount), 0);

      return {
        totalOutstandingBalance: totalBalance,
        unpaidItemsCount: charges.length,
        dues: charges.map((c) => ({
          title: c.title,
          type: c.type,
          amount: Number(c.amount),
          dueDate: c.dueDate.toISOString().slice(0, 10),
          status: c.status,
        })),
      };
    }

    // ----------------------------------------------------
    // 18. get_leaves
    // ----------------------------------------------------
    case 'get_leaves': {
      if (user.role === Role.ADMIN) {
        const { buildingFilter } = await resolveScopedBuildingFilter(user, args.buildingId);
        const leaves = await prisma.leave.findMany({
          where: {
            ...(args.status ? { status: args.status as LeaveStatus } : {}),
            ...(args.leaveType ? { leaveType: args.leaveType as LeaveType } : {}),
            user: { buildingId: buildingFilter },
          },
          include: {
            user: { select: { name: true, role: true } },
          },
          orderBy: { startDate: 'desc' },
          take: 20,
        });

        return {
          scope: 'SOCIETY_LEAVE_RECORDS',
          totalLeaves: leaves.length,
          leaves: leaves.map((l) => ({
            id: l.id,
            employeeName: l.user.name,
            role: l.user.role,
            leaveType: l.leaveType,
            startDate: l.startDate.toISOString().slice(0, 10),
            endDate: l.endDate.toISOString().slice(0, 10),
            reason: l.reason,
            status: l.status,
            reviewedBy: l.reviewedBy || 'Not yet reviewed',
            reviewNotes: l.reviewNotes || 'None',
          })),
        };
      }

      if (user.role === Role.STAFF || user.role === Role.SECURITY) {
        const leaves = await prisma.leave.findMany({
          where: {
            userId: user.userId,
            ...(args.status ? { status: args.status as LeaveStatus } : {}),
            ...(args.leaveType ? { leaveType: args.leaveType as LeaveType } : {}),
          },
          orderBy: { startDate: 'desc' },
          take: 10,
        });

        return {
          scope: 'MY_PERSONAL_LEAVES',
          totalApplications: leaves.length,
          leaves: leaves.map((l) => ({
            id: l.id,
            leaveType: l.leaveType,
            startDate: l.startDate.toISOString().slice(0, 10),
            endDate: l.endDate.toISOString().slice(0, 10),
            reason: l.reason,
            status: l.status,
            reviewedBy: l.reviewedBy || 'Pending supervisor action',
            reviewNotes: l.reviewNotes || 'Awaiting review',
          })),
        };
      }

      throw new Error('Residents cannot query staff leave applications.');
    }

    default:
      throw new Error(`Unsupported AI tool called: ${name}`);
  }
}
