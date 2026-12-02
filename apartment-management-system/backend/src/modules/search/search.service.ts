import prisma from '../../config/prisma';
import { Role, NoticeAudience } from '@prisma/client';
import { AuthUserPayload } from '../../@types/express';
import { getAdminBuildingIds } from '../../utils/tenantScope';

export interface SearchResultItem {
  id: string;
  category: 'FLAT' | 'PERSON' | 'COMPLAINT' | 'NOTICE' | 'FACILITY' | 'BILLING' | 'VISITOR' | 'DELIVERY';
  title: string;
  subtitle: string;
  tab: string; // target tab in UI for quick jump
  metadata?: any;
}

export class SearchService {
  /**
   * Role-aware global search across society data
   */
  async globalSearch(query: string, user: AuthUserPayload): Promise<SearchResultItem[]> {
    const q = query.trim();
    if (!q || q.length < 2) return [];

    const buildingId = user.buildingId;
    const results: SearchResultItem[] = [];

    // Helper for case-insensitive partial match
    const containsFilter = { contains: q, mode: 'insensitive' as const };

    // ====================================================
    // 1. ADMIN SEARCH (Strictly scoped to owned buildings)
    // ====================================================
    if (user.role === Role.ADMIN) {
      const ownedBuildingIds = await getAdminBuildingIds(user);
      if (ownedBuildingIds.length === 0) return [];
      const adminBuildingFilter = { in: ownedBuildingIds };

      const [flats, users, issues, notices, facilities] = await Promise.all([
        // Flats
        prisma.flat.findMany({
          where: {
            buildingId: adminBuildingFilter,
            OR: [
              { flatNumber: containsFilter },
              { block: containsFilter },
            ],
          },
          take: 5,
          include: {
            residents: { include: { user: { select: { name: true } } } },
          },
        }),

        // Residents & Staff
        prisma.user.findMany({
          where: {
            buildingId: adminBuildingFilter,
            OR: [
              { name: containsFilter },
              { email: containsFilter },
              { phone: containsFilter },
            ],
          },
          take: 5,
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            residentProfile: { include: { flat: { select: { flatNumber: true } } } },
            staffProfile: { select: { designation: true } },
          },
        }),

        // Complaints & Issues
        prisma.issue.findMany({
          where: {
            buildingId: adminBuildingFilter,
            OR: [
              { title: containsFilter },
              { description: containsFilter },
            ],
          },
          take: 5,
          include: { flat: { select: { flatNumber: true } } },
        }),

        // Notices
        prisma.notice.findMany({
          where: {
            buildingId: adminBuildingFilter,
            OR: [
              { title: containsFilter },
              { content: containsFilter },
            ],
          },
          take: 5,
        }),

        // Facilities
        prisma.facility.findMany({
          where: {
            buildingId: adminBuildingFilter,
            OR: [
              { name: containsFilter },
              { description: containsFilter },
            ],
          },
          take: 5,
        }),
      ]);

      // Format Flats
      flats.forEach((f) => {
        const residents = f.residents.map((rp: any) => rp.user.name).join(', ') || 'Vacant';
        results.push({
          id: f.id,
          category: 'FLAT',
          title: `Unit ${f.flatNumber} (Floor ${f.floor})`,
          subtitle: `Residents: ${residents}`,
          tab: 'flats',
        });
      });

      // Format Users
      users.forEach((u) => {
        const detail =
          u.role === Role.RESIDENT && u.residentProfile?.flat
            ? `Flat ${u.residentProfile.flat.flatNumber}`
            : u.role === Role.STAFF
            ? u.staffProfile?.designation || 'Staff Member'
            : u.role;
        results.push({
          id: u.id,
          category: 'PERSON',
          title: u.name,
          subtitle: `${detail} • ${u.email}`,
          tab: 'users',
        });
      });

      // Format Issues
      issues.forEach((iss) => {
        results.push({
          id: iss.id,
          category: 'COMPLAINT',
          title: iss.title,
          subtitle: `Unit ${iss.flat?.flatNumber || 'Society'} • Status: ${iss.status}`,
          tab: 'complaints',
        });
      });

      // Format Notices
      notices.forEach((n) => {
        results.push({
          id: n.id,
          category: 'NOTICE',
          title: n.title,
          subtitle: `Audience: ${n.audience} • ${new Date(n.createdAt).toLocaleDateString()}`,
          tab: 'notices',
        });
      });

      // Format Facilities
      facilities.forEach((fac) => {
        results.push({
          id: fac.id,
          category: 'FACILITY',
          title: fac.name,
          subtitle: `${fac.type} • Fee: Rs. ${fac.bookingFee}`,
          tab: 'bookings',
        });
      });
    }

    // ====================================================
    // 2. RESIDENT SEARCH
    // ====================================================
    else if (user.role === Role.RESIDENT) {
      if (!buildingId) return [];
      const residentProf = await prisma.residentProfile.findUnique({
        where: { userId: user.userId },
        include: { flat: true },
      });

      const [facilities, notices, myIssues, myCharges] = await Promise.all([
        // Facilities
        prisma.facility.findMany({
          where: {
            buildingId: buildingId || undefined,
            isActive: true,
            OR: [{ name: containsFilter }, { description: containsFilter }],
          },
          take: 5,
        }),

        // Notices
        prisma.notice.findMany({
          where: {
            buildingId: buildingId || undefined,
            audience: { in: [NoticeAudience.ALL, NoticeAudience.RESIDENTS] },
            OR: [{ title: containsFilter }, { content: containsFilter }],
          },
          take: 5,
        }),

        // My Issues
        prisma.issue.findMany({
          where: {
            reporterId: user.userId,
            OR: [{ title: containsFilter }, { description: containsFilter }],
          },
          take: 5,
        }),

        // My Charges
        residentProf?.flatId
          ? prisma.charge.findMany({
              where: {
                flatId: residentProf.flatId,
                OR: [{ title: containsFilter }, { description: containsFilter }],
              },
              take: 5,
            })
          : [],
      ]);

      facilities.forEach((fac) => {
        results.push({
          id: fac.id,
          category: 'FACILITY',
          title: fac.name,
          subtitle: `Available amenity • Hours: ${fac.opensAt} - ${fac.closesAt}`,
          tab: 'amenities',
        });
      });

      notices.forEach((n) => {
        results.push({
          id: n.id,
          category: 'NOTICE',
          title: n.title,
          subtitle: `Society Announcement • ${new Date(n.createdAt).toLocaleDateString()}`,
          tab: 'notices',
        });
      });

      myIssues.forEach((iss) => {
        results.push({
          id: iss.id,
          category: 'COMPLAINT',
          title: iss.title,
          subtitle: `My Complaint • Status: ${iss.status}`,
          tab: 'complaints',
        });
      });

      myCharges.forEach((chg) => {
        results.push({
          id: chg.id,
          category: 'BILLING',
          title: chg.title,
          subtitle: `Invoice: Rs. ${chg.amount} • Status: ${chg.status}`,
          tab: 'dues',
        });
      });
    }

    // ====================================================
    // 3. STAFF SEARCH
    // ====================================================
    else if (user.role === Role.STAFF) {
      if (!buildingId) return [];
      const [workOrders, notices] = await Promise.all([
        prisma.issue.findMany({
          where: {
            assignedToId: user.userId,
            OR: [{ title: containsFilter }, { description: containsFilter }],
          },
          take: 5,
          include: { flat: { select: { flatNumber: true } } },
        }),
        prisma.notice.findMany({
          where: {
            buildingId: buildingId || undefined,
            audience: { in: [NoticeAudience.ALL, NoticeAudience.STAFF] },
            OR: [{ title: containsFilter }, { content: containsFilter }],
          },
          take: 5,
        }),
      ]);

      workOrders.forEach((wo) => {
        results.push({
          id: wo.id,
          category: 'COMPLAINT',
          title: wo.title,
          subtitle: `Assigned Work Order • Unit ${wo.flat?.flatNumber || 'Common'} • Status: ${wo.status}`,
          tab: 'workorders',
        });
      });

      notices.forEach((n) => {
        results.push({
          id: n.id,
          category: 'NOTICE',
          title: n.title,
          subtitle: `Staff Notice • ${new Date(n.createdAt).toLocaleDateString()}`,
          tab: 'announcements',
        });
      });
    }

    // ====================================================
    // 4. SECURITY SEARCH
    // ====================================================
    else if (user.role === Role.SECURITY) {
      if (!buildingId) return [];
      const [visitors, deliveries, events] = await Promise.all([
        prisma.visitor.findMany({
          where: {
            buildingId: buildingId || undefined,
            OR: [
              { name: containsFilter },
              { vehicleNo: containsFilter },
              { phone: containsFilter },
            ],
          },
          take: 5,
          include: { flat: { select: { flatNumber: true } } },
        }),
        prisma.delivery.findMany({
          where: {
            buildingId: buildingId || undefined,
            OR: [
              { company: containsFilter },
              { trackingNo: containsFilter },
              { deliveryPerson: containsFilter },
            ],
          },
          take: 5,
          include: { flat: { select: { flatNumber: true } } },
        }),
        prisma.booking.findMany({
          where: {
            buildingId: buildingId || undefined,
            status: 'CONFIRMED',
            startTime: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
            facility: {
              name: containsFilter,
            },
          },
          take: 5,
          include: {
            facility: { select: { name: true } },
            flat: { select: { flatNumber: true } },
            user: { select: { name: true } },
          },
        }),
      ]);

      visitors.forEach((v) => {
        results.push({
          id: v.id,
          category: 'VISITOR',
          title: `Visitor: ${v.name}`,
          subtitle: `Target: Unit ${v.flat.flatNumber} • Status: ${v.status} • Phone: ${v.phone}`,
          tab: 'visitors',
        });
      });

      deliveries.forEach((d) => {
        results.push({
          id: d.id,
          category: 'DELIVERY',
          title: `Delivery: ${d.company}`,
          subtitle: `Target: Unit ${d.flat.flatNumber} • Status: ${d.status} • Tracking: ${d.trackingNo || 'N/A'}`,
          tab: 'deliveries',
        });
      });

      events.forEach((ev) => {
        results.push({
          id: ev.id,
          category: 'FACILITY',
          title: `Event at ${ev.facility.name}`,
          subtitle: `Host: Unit ${ev.flat.flatNumber} (${ev.user.name})`,
          tab: 'events',
        });
      });
    }

    return results;
  }
}

export const searchService = new SearchService();
