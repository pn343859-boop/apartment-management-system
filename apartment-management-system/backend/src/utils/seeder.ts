import {
  PrismaClient,
  Role,
  Shift,
  IssueCategory,
  IssuePriority,
  IssueStatus,
  ChargeType,
  ChargeStatus,
  PaymentStatus,
  SalaryStatus,
  AttendanceStatus,
  VisitorStatus,
  DeliveryStatus,
  NoticeAudience,
  NoticePriority,
  NotificationType,
  InvitationStatus,
  LeaveType,
  LeaveStatus,
  FacilityType,
  BookingStatus,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

export async function seedDatabase(prisma: PrismaClient) {
  console.log('🌱 Starting database seeding with verified comprehensive datasets...');

  const defaultPassword = await bcrypt.hash('User@123456', 10);
  const adminPassword = await bcrypt.hash('Admin@123456', 10);

  // 1. Create Default Admin User
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@apartai.com' },
    update: {},
    create: {
      email: 'admin@apartai.com',
      name: 'Super Administrator',
      phone: '+91 9876543210',
      passwordHash: adminPassword,
      role: Role.ADMIN,
      adminProfile: {
        create: {
          title: 'Head Property Manager',
          notes: 'Master administrator with access across all buildings',
        },
      },
    },
  });
  console.log('✅ Created/Verified Admin: admin@apartai.com');

  // 2. Create Building A & Building B
  const buildingA = await prisma.building.upsert({
    where: { code: 'BLD-A' },
    update: { ownerId: adminUser.id },
    create: {
      name: 'Green Heights Tower A',
      code: 'BLD-A',
      location: 'Bengaluru, Karnataka',
      address: '100 Silicon Boulevard, Outer Ring Rd',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560103',
      totalFloors: 10,
      ownerId: adminUser.id,
    },
  });

  const buildingB = await prisma.building.upsert({
    where: { code: 'BLD-B' },
    update: { ownerId: adminUser.id },
    create: {
      name: 'Skyline Palms Tower B',
      code: 'BLD-B',
      location: 'Bengaluru, Karnataka',
      address: '102 Silicon Boulevard, Outer Ring Rd',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560103',
      totalFloors: 8,
      ownerId: adminUser.id,
    },
  });
  console.log('✅ Created Buildings:', buildingA.name, buildingB.name);

  // 3. Create Flats for Building A & B
  const flatsDataA = [
    { flatNumber: 'A-101', floor: 1, bhkType: '2BHK', areaSqFt: 1250 },
    { flatNumber: 'A-102', floor: 1, bhkType: '3BHK', areaSqFt: 1600 },
    { flatNumber: 'A-201', floor: 2, bhkType: '2BHK', areaSqFt: 1250 },
    { flatNumber: 'A-202', floor: 2, bhkType: '3BHK', areaSqFt: 1650 },
  ];

  const createdFlatsA: Record<string, any> = {};
  for (const f of flatsDataA) {
    const flat = await prisma.flat.upsert({
      where: {
        buildingId_flatNumber: {
          buildingId: buildingA.id,
          flatNumber: f.flatNumber,
        },
      },
      update: {},
      create: {
        buildingId: buildingA.id,
        flatNumber: f.flatNumber,
        floor: f.floor,
        bhkType: f.bhkType,
        areaSqFt: f.areaSqFt,
      },
    });
    createdFlatsA[f.flatNumber] = flat;
  }

  const flatB101 = await prisma.flat.upsert({
    where: {
      buildingId_flatNumber: {
        buildingId: buildingB.id,
        flatNumber: 'B-101',
      },
    },
    update: {},
    create: {
      buildingId: buildingB.id,
      flatNumber: 'B-101',
      floor: 1,
      bhkType: '2BHK',
      areaSqFt: 1180,
    },
  });
  console.log('✅ Created Flats for Tower A and Tower B');

  // 4. Create Residents
  const residentRahul = await prisma.user.upsert({
    where: { email: 'resident@apartai.com' },
    update: {},
    create: {
      email: 'resident@apartai.com',
      name: 'Rahul Verma',
      phone: '+91 9811122233',
      passwordHash: defaultPassword,
      role: Role.RESIDENT,
      buildingId: buildingA.id,
      residentProfile: {
        create: {
          flatId: createdFlatsA['A-101'].id,
          isPrimaryOwner: true,
        },
      },
    },
  });

  const residentPriya = await prisma.user.upsert({
    where: { email: 'priya@apartai.com' },
    update: {},
    create: {
      email: 'priya@apartai.com',
      name: 'Priya Iyer',
      phone: '+91 9844455566',
      passwordHash: defaultPassword,
      role: Role.RESIDENT,
      buildingId: buildingA.id,
      residentProfile: {
        create: {
          flatId: createdFlatsA['A-102'].id,
          isPrimaryOwner: true,
        },
      },
    },
  });
  console.log('✅ Created Residents: Rahul Verma (A-101), Priya Iyer (A-102)');

  // 5. Create Staff User
  const staffRamesh = await prisma.user.upsert({
    where: { email: 'staff@apartai.com' },
    update: {},
    create: {
      email: 'staff@apartai.com',
      name: 'Ramesh Kumar',
      phone: '+91 9722233344',
      passwordHash: defaultPassword,
      role: Role.STAFF,
      buildingId: buildingA.id,
      staffProfile: {
        create: {
          designation: 'Senior Electrician & Technician',
          monthlySalary: 22000,
          assignedShift: Shift.MORNING,
        },
      },
    },
  });
  console.log('✅ Created Staff: Ramesh Kumar (Technician)');

  // 6. Create Security User
  const securitySuresh = await prisma.user.upsert({
    where: { email: 'security@apartai.com' },
    update: {},
    create: {
      email: 'security@apartai.com',
      name: 'Suresh Singh',
      phone: '+91 9633344455',
      passwordHash: defaultPassword,
      role: Role.SECURITY,
      buildingId: buildingA.id,
      securityProfile: {
        create: {
          badgeNumber: 'SEC-A-01',
          agencyName: 'BlackShield Security Services',
          monthlySalary: 18000,
          assignedShift: Shift.MORNING,
        },
      },
    },
  });
  console.log('✅ Created Security: Suresh Singh (Badge SEC-A-01)');

  // 7. Create Sample Invitation Passkeys
  await prisma.invitation.upsert({
    where: { token: 'BLD-A-INV-9821' },
    update: {},
    create: {
      token: 'BLD-A-INV-9821',
      role: Role.RESIDENT,
      status: InvitationStatus.PENDING,
      buildingId: buildingA.id,
      flatId: createdFlatsA['A-201'].id,
      createdById: adminUser.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  // 8. Create Charges & Payments (Idempotent)
  const existingTxn = await prisma.payment.findUnique({
    where: { transactionRef: 'TXN-99824' },
  });

  if (!existingTxn) {
    await prisma.charge.create({
      data: {
        buildingId: buildingA.id,
        flatId: createdFlatsA['A-101'].id,
        type: ChargeType.MAINTENANCE,
        title: 'Monthly Society Maintenance - August 2026',
        description: 'Includes water, security, common electricity, elevator maintenance.',
        amount: 2500,
        dueDate: new Date('2026-08-31'),
        status: ChargeStatus.PAID,
        payments: {
          create: {
            userId: residentRahul.id,
            amountPaid: 2500,
            status: PaymentStatus.SUCCESS,
            transactionRef: 'TXN-99824',
            paymentMethod: 'SIMULATED_UPI',
            paidAt: new Date('2026-08-28'),
          },
        },
      },
    });
  }

  const existingPendingA102 = await prisma.charge.findFirst({
    where: { flatId: createdFlatsA['A-102'].id, title: 'Monthly Society Maintenance - September 2026' },
  });
  if (!existingPendingA102) {
    await prisma.charge.create({
      data: {
        buildingId: buildingA.id,
        flatId: createdFlatsA['A-102'].id,
        type: ChargeType.MAINTENANCE,
        title: 'Monthly Society Maintenance - September 2026',
        description: 'Regular monthly society maintenance fee.',
        amount: 2500,
        dueDate: new Date('2026-09-30'),
        status: ChargeStatus.PENDING,
      },
    });
  }

  const existingOverdueA201 = await prisma.charge.findFirst({
    where: { flatId: createdFlatsA['A-201'].id, title: 'Society Maintenance Assessment - August 2026' },
  });
  if (!existingOverdueA201) {
    await prisma.charge.create({
      data: {
        buildingId: buildingA.id,
        flatId: createdFlatsA['A-201'].id,
        type: ChargeType.MAINTENANCE,
        title: 'Society Maintenance Assessment - August 2026',
        description: 'Quarterly maintenance assessment.',
        amount: 3200,
        dueDate: new Date('2026-08-31'),
        status: ChargeStatus.OVERDUE,
      },
    });
  }

  const existingWaterB101 = await prisma.charge.findFirst({
    where: { flatId: flatB101.id, title: 'Quarterly Water & Utilities Surcharge' },
  });
  if (!existingWaterB101) {
    await prisma.charge.create({
      data: {
        buildingId: buildingB.id,
        flatId: flatB101.id,
        type: ChargeType.WATER,
        title: 'Quarterly Water & Utilities Surcharge',
        description: 'Tower B commercial water consumption charges.',
        amount: 2800,
        dueDate: new Date('2026-10-15'),
        status: ChargeStatus.PENDING,
      },
    });
  }
  console.log('✅ Created Charges & Payment history');

  // 9. Create Employee Salaries
  await prisma.salary.upsert({
    where: {
      userId_month: {
        userId: securitySuresh.id,
        month: '2026-08',
      },
    },
    update: {},
    create: {
      userId: securitySuresh.id,
      buildingId: buildingA.id,
      month: '2026-08',
      amount: 18000,
      status: SalaryStatus.PAID,
      paidAt: new Date('2026-08-31'),
      transactionRef: 'SAL-SEC-202608',
      notes: 'August 2026 salary credited successfully',
    },
  });

  await prisma.salary.upsert({
    where: {
      userId_month: {
        userId: staffRamesh.id,
        month: '2026-08',
      },
    },
    update: {},
    create: {
      userId: staffRamesh.id,
      buildingId: buildingA.id,
      month: '2026-08',
      amount: 22000,
      status: SalaryStatus.PAID,
      paidAt: new Date('2026-08-31'),
      transactionRef: 'SAL-STF-202608',
      notes: 'August 2026 salary credited successfully',
    },
  });
  console.log('✅ Created Salary records for Staff & Security');

  // 10. Create Attendance Records
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  await prisma.attendance.upsert({
    where: {
      userId_date: {
        userId: securitySuresh.id,
        date: today,
      },
    },
    update: {},
    create: {
      userId: securitySuresh.id,
      buildingId: buildingA.id,
      date: today,
      shift: Shift.MORNING,
      checkIn: new Date(Date.now() - 4 * 60 * 60 * 1000),
      status: AttendanceStatus.PRESENT,
      notes: 'On duty at main gate checkpoint',
    },
  });

  await prisma.attendance.upsert({
    where: {
      userId_date: {
        userId: staffRamesh.id,
        date: today,
      },
    },
    update: {},
    create: {
      userId: staffRamesh.id,
      buildingId: buildingA.id,
      date: today,
      shift: Shift.MORNING,
      checkIn: new Date(Date.now() - 3 * 60 * 60 * 1000),
      status: AttendanceStatus.PRESENT,
      notes: 'Attending to Tower A plumbing work orders',
    },
  });
  console.log('✅ Created Attendance for Security Suresh and Staff Ramesh');

  // 11. Create Issues / Complaints (Idempotent)
  const existingIssue1 = await prisma.issue.findFirst({
    where: { title: 'Water pressure drop in master bathroom' },
  });
  if (!existingIssue1) {
    await prisma.issue.create({
      data: {
        title: 'Water pressure drop in master bathroom',
        description: 'The overhead line pressure seems low since morning.',
        category: IssueCategory.PLUMBING,
        priority: IssuePriority.MEDIUM,
        status: IssueStatus.IN_PROGRESS,
        buildingId: buildingA.id,
        flatId: createdFlatsA['A-101'].id,
        reporterId: residentRahul.id,
        assignedToId: staffRamesh.id,
      },
    });
  }

  const existingIssue2 = await prisma.issue.findFirst({
    where: { title: 'Elevator humming noise in Tower A' },
  });
  if (!existingIssue2) {
    await prisma.issue.create({
      data: {
        title: 'Elevator humming noise in Tower A',
        description: 'Lift 1 makes vibration noises when descending past Floor 4.',
        category: IssueCategory.LIFT_PROBLEM,
        priority: IssuePriority.HIGH,
        status: IssueStatus.OPEN,
        buildingId: buildingA.id,
        reporterId: residentPriya.id,
      },
    });
  }
  console.log('✅ Created Maintenance Issues');

  // 12. Create Visitor & Delivery Records (Idempotent)
  const existingVisitor = await prisma.visitor.findFirst({
    where: { phone: '+91 9988776655' },
  });
  if (!existingVisitor) {
    await prisma.visitor.create({
      data: {
        buildingId: buildingA.id,
        flatId: createdFlatsA['A-102'].id,
        name: 'Vikram Joshi',
        phone: '+91 9988776655',
        purpose: 'Family visit',
        vehicleNo: 'KA 03 MX 1122',
        status: VisitorStatus.CHECKED_IN,
      },
    });
  }

  const existingDelivery1 = await prisma.delivery.findFirst({
    where: { trackingNo: 'AMZ-88992211' },
  });
  if (!existingDelivery1) {
    await prisma.delivery.create({
      data: {
        buildingId: buildingA.id,
        flatId: createdFlatsA['A-101'].id,
        company: 'Amazon',
        deliveryPerson: 'Mahesh (Amazon Logistics)',
        trackingNo: 'AMZ-88992211',
        status: DeliveryStatus.RECEIVED_AT_GATE,
        notes: 'Package kept securely at Guard Post A',
      },
    });
  }

  const existingDelivery2 = await prisma.delivery.findFirst({
    where: { trackingNo: 'BLU-44556677' },
  });
  if (!existingDelivery2) {
    await prisma.delivery.create({
      data: {
        buildingId: buildingA.id,
        flatId: createdFlatsA['A-102'].id,
        company: 'BlueDart Express',
        deliveryPerson: 'Sunil Courier',
        trackingNo: 'BLU-44556677',
        status: DeliveryStatus.RECEIVED_AT_GATE,
        notes: 'Document envelope held at gate',
      },
    });
  }
  console.log('✅ Created Visitor and Delivery records');

  // 13. Create Notice & Notifications (Idempotent)
  let waterNotice = await prisma.notice.findFirst({
    where: { title: 'Overhead Water Tank Cleaning Notice' },
  });
  if (!waterNotice) {
    waterNotice = await prisma.notice.create({
      data: {
        buildingId: buildingA.id,
        authorId: adminUser.id,
        title: 'Overhead Water Tank Cleaning Notice',
        content: 'The overhead water tanks in Tower A will undergo quarterly sanitization this Saturday from 10:00 AM to 2:00 PM. Please store sufficient water.',
        audience: NoticeAudience.ALL,
        priority: NoticePriority.HIGH,
      },
    });
  }

  const existingFireNotice = await prisma.notice.findFirst({
    where: { title: 'Emergency Fire Drill & Alarm Testing' },
  });
  if (!existingFireNotice) {
    await prisma.notice.create({
      data: {
        buildingId: buildingA.id,
        authorId: adminUser.id,
        title: 'Emergency Fire Drill & Alarm Testing',
        content: 'Mandatory annual fire drill will take place on Sunday 11:00 AM. Please keep balcony corridors clear.',
        audience: NoticeAudience.ALL,
        priority: NoticePriority.URGENT,
        isEmergency: true,
      },
    });
  }

  await prisma.noticeAcknowledgment.upsert({
    where: {
      noticeId_userId: {
        noticeId: waterNotice.id,
        userId: residentRahul.id,
      },
    },
    update: {},
    create: {
      noticeId: waterNotice.id,
      userId: residentRahul.id,
    },
  });

  // 14. Create Sample Leave Records (Idempotent)
  const existingLeave1 = await prisma.leave.findFirst({
    where: { userId: staffRamesh.id, reason: 'Acute fever and viral doctor consultation' },
  });
  if (!existingLeave1) {
    await prisma.leave.create({
      data: {
        userId: staffRamesh.id,
        leaveType: LeaveType.SICK,
        startDate: new Date('2026-08-29'),
        endDate: new Date('2026-08-29'),
        reason: 'Acute fever and viral doctor consultation',
        status: LeaveStatus.APPROVED,
        reviewedBy: 'Super Administrator',
        reviewNotes: 'Medical certificate approved by Management Committee.',
      },
    });
  }

  const existingLeave2 = await prisma.leave.findFirst({
    where: { userId: securitySuresh.id, reason: 'Family function out of town' },
  });
  if (!existingLeave2) {
    await prisma.leave.create({
      data: {
        userId: securitySuresh.id,
        leaveType: LeaveType.CASUAL,
        startDate: new Date('2026-09-05'),
        endDate: new Date('2026-09-06'),
        reason: 'Family function out of town',
        status: LeaveStatus.PENDING,
        reviewNotes: 'Pending reliever shift assignment from BlackShield Security.',
      },
    });
  }

  const existingNotif = await prisma.notification.findFirst({
    where: { userId: residentRahul.id, title: 'Package Arrived at Main Gate' },
  });
  if (!existingNotif) {
    await prisma.notification.create({
      data: {
        userId: residentRahul.id,
        type: NotificationType.DELIVERY,
        title: 'Package Arrived at Main Gate',
        message: 'An Amazon parcel for Flat A-101 has been received at the security gate.',
        metadata: { trackingNo: 'AMZ-88992211' },
      },
    });
  }

  // 15. Create Society Facilities & Amenities
  const clubhouse = await prisma.facility.upsert({
    where: { id: 'fac-clubhouse-01' },
    update: {},
    create: {
      id: 'fac-clubhouse-01',
      buildingId: buildingA.id,
      name: 'Grand Clubhouse & Lounge',
      type: FacilityType.CLUBHOUSE,
      description: 'Air-conditioned community recreational lounge with indoor games, library, and coffee lounge.',
      capacity: 60,
      bookingFee: 0,
      depositAmount: 0,
      opensAt: '06:00',
      closesAt: '22:00',
      requiresApproval: false,
      rules: 'Shoes must be removed at the carpet area. Non-residents must be accompanied by an owner.',
    },
  });

  const partyHall = await prisma.facility.upsert({
    where: { id: 'fac-partyhall-01' },
    update: {},
    create: {
      id: 'fac-partyhall-01',
      buildingId: buildingA.id,
      name: 'Celebration Banquet & Party Hall',
      type: FacilityType.PARTY_HALL,
      description: 'Fully equipped banquet hall with audio-visual system, pantry counter, and 120-guest capacity.',
      capacity: 120,
      bookingFee: 2500,
      depositAmount: 2000,
      opensAt: '09:00',
      closesAt: '23:00',
      requiresApproval: true,
      rules: 'Music must be lowered after 10:00 PM per society bylaws. Cleaning deposit refundable within 48h.',
    },
  });

  await prisma.facility.upsert({
    where: { id: 'fac-pool-01' },
    update: {},
    create: {
      id: 'fac-pool-01',
      buildingId: buildingA.id,
      name: 'Olympic Infinity Swimming Pool',
      type: FacilityType.SWIMMING_POOL,
      description: 'Temperature-regulated pool with certified lifeguard and separate toddler splash pool.',
      capacity: 35,
      bookingFee: 0,
      depositAmount: 0,
      opensAt: '06:00',
      closesAt: '21:00',
      requiresApproval: false,
      rules: 'Proper synthetic swimwear is mandatory. Children under 12 must be supervised.',
    },
  });

  await prisma.facility.upsert({
    where: { id: 'fac-gym-01' },
    update: {},
    create: {
      id: 'fac-gym-01',
      buildingId: buildingA.id,
      name: 'Pro-Fitness Gym & Cardio Center',
      type: FacilityType.GYM,
      description: 'Fully equipped commercial fitness facility with free weights, treadmills, and elliptical trainers.',
      capacity: 25,
      bookingFee: 0,
      depositAmount: 0,
      opensAt: '05:30',
      closesAt: '22:00',
      requiresApproval: false,
      rules: 'Wipe machines after use. Personal gym towel is compulsory.',
    },
  });

  const tennis = await prisma.facility.upsert({
    where: { id: 'fac-tennis-01' },
    update: {},
    create: {
      id: 'fac-tennis-01',
      buildingId: buildingA.id,
      name: 'Synthetic Floodlit Tennis Court',
      type: FacilityType.TENNIS_COURT,
      description: 'Tournament-grade synthetic surface tennis court with night floodlights.',
      capacity: 4,
      bookingFee: 150,
      depositAmount: 0,
      opensAt: '06:00',
      closesAt: '21:00',
      requiresApproval: false,
      rules: 'Non-marking sports shoes only. Maximum 1 hour continuous booking during peak hours.',
    },
  });

  // 16. Create Sample Facility Bookings (Idempotent)
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const startSlot = new Date(tomorrow);
  startSlot.setHours(18, 0, 0, 0);
  const endSlot = new Date(tomorrow);
  endSlot.setHours(21, 0, 0, 0);

  const existingBooking1 = await prisma.booking.findFirst({
    where: { facilityId: partyHall.id, userId: residentRahul.id },
  });
  if (!existingBooking1) {
    await prisma.booking.create({
      data: {
        facilityId: partyHall.id,
        userId: residentRahul.id,
        flatId: createdFlatsA['A-101'].id,
        buildingId: buildingA.id,
        startTime: startSlot,
        endTime: endSlot,
        guestsCount: 40,
        purpose: 'Family Birthday Celebration',
        totalFee: 2500,
        depositAmount: 2000,
        status: BookingStatus.CONFIRMED,
        approvedById: adminUser.id,
        approvedAt: new Date(),
      },
    });
  }

  const dayAfter = new Date();
  dayAfter.setDate(dayAfter.getDate() + 2);
  const tennisStart = new Date(dayAfter);
  tennisStart.setHours(7, 0, 0, 0);
  const tennisEnd = new Date(dayAfter);
  tennisEnd.setHours(8, 0, 0, 0);

  const existingBooking2 = await prisma.booking.findFirst({
    where: { facilityId: tennis.id, userId: residentPriya.id },
  });
  if (!existingBooking2) {
    await prisma.booking.create({
      data: {
        facilityId: tennis.id,
        userId: residentPriya.id,
        flatId: createdFlatsA['A-102'].id,
        buildingId: buildingA.id,
        startTime: tennisStart,
        endTime: tennisEnd,
        guestsCount: 2,
        purpose: 'Morning practice match',
        totalFee: 150,
        status: BookingStatus.CONFIRMED,
      },
    });
  }

  console.log('🌟 Comprehensive database seed completed successfully!');
}
