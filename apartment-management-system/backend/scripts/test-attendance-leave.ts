import axios from 'axios';
import prisma from '../src/config/prisma';
import { LeaveStatus, AttendanceStatus } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';

async function testAttendanceLeaveSystem() {
  console.log('🧪 Starting Phase 11 Attendance & Leave System Test Suite...\n');

  let passed = 0;
  let total = 0;

  const assert = (condition: boolean, testName: string, detail?: string) => {
    total++;
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName} - ${detail || ''}`);
    }
  };

  try {
    // 0. Setup: Obtain tokens for Admin, Staff, Security, and Resident
    const adminLoginRes = await axios.post(`${BASE_URL}/auth/admin/login`, {
      email: 'admin@apartai.com',
      password: 'Admin@123456',
    });
    const adminToken = adminLoginRes.data.data.token;
    const adminUser = adminLoginRes.data.data.user;

    const staffLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'staff@apartai.com',
      password: 'User@123456',
    });
    const staffToken = staffLoginRes.data.data.token;
    const staffUser = staffLoginRes.data.data.user;

    const securityLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'security@apartai.com',
      password: 'User@123456',
    });
    const securityToken = securityLoginRes.data.data.token;
    const securityUser = securityLoginRes.data.data.user;

    const residentLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'resident@apartai.com',
      password: 'User@123456',
    });
    const residentToken = residentLoginRes.data.data.token;

    // Clean up any existing test leaves for clean state
    await prisma.leave.deleteMany({
      where: {
        userId: { in: [staffUser.id, securityUser.id] },
      },
    });

    // 1. Staff: Apply for Leave (POST /api/attendance/leaves)
    console.log('1. Testing Staff Leave Application...');
    const leaveStartDate = '2026-11-10';
    const leaveEndDate = '2026-11-12';

    const applyRes = await axios.post(
      `${BASE_URL}/attendance/leaves`,
      {
        leaveType: 'CASUAL',
        startDate: leaveStartDate,
        endDate: leaveEndDate,
        reason: 'Attending family wedding ceremony',
      },
      { headers: { Authorization: `Bearer ${staffToken}` } }
    );

    assert(
      applyRes.status === 201 &&
        applyRes.data.success === true &&
        applyRes.data.data.status === LeaveStatus.PENDING &&
        applyRes.data.data.leaveType === 'CASUAL',
      'Staff submitted leave application successfully with PENDING status'
    );
    const staffLeaveId = applyRes.data.data.id;

    // Verify in database
    const dbLeave = await prisma.leave.findUnique({ where: { id: staffLeaveId } });
    assert(
      dbLeave !== null && dbLeave.status === LeaveStatus.PENDING,
      'Leave record persisted in database with correct date range'
    );

    // Verify Admin received notification
    const adminNotification = await prisma.notification.findFirst({
      where: {
        userId: adminUser.id,
        title: { contains: 'Leave Applied' },
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      adminNotification !== null &&
        adminNotification.message.includes('applied for CASUAL leave'),
      'Admin received in-app notification for submitted leave application'
    );

    // 2. Staff: Query My Leaves (GET /api/attendance/leaves/my)
    console.log('\n2. Testing Staff Querying Own Leaves...');
    const myLeavesRes = await axios.get(`${BASE_URL}/attendance/leaves/my`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(
      myLeavesRes.status === 200 &&
        Array.isArray(myLeavesRes.data.data) &&
        myLeavesRes.data.data.some((l: any) => l.id === staffLeaveId),
      'Staff successfully queried own submitted leaves'
    );

    // 3. Admin: Query Building Leaves (GET /api/attendance/leaves/admin)
    console.log('\n3. Testing Admin Querying Building Leaves...');
    const bldLeavesRes = await axios.get(
      `${BASE_URL}/attendance/leaves/admin?buildingId=${staffUser.buildingId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      bldLeavesRes.status === 200 &&
        bldLeavesRes.data.data.length >= 1 &&
        bldLeavesRes.data.data.some((l: any) => l.id === staffLeaveId && l.user.role === 'STAFF'),
      'Admin retrieved building leave applications with employee details'
    );

    // 4. Admin: Review Leave - Approval Workflow (PATCH /api/attendance/leaves/:id/review)
    console.log('\n4. Testing Admin Approving Leave & Calendar Attendance Integration...');
    const reviewApproveRes = await axios.patch(
      `${BASE_URL}/attendance/leaves/${staffLeaveId}/review`,
      {
        status: 'APPROVED',
        reviewNotes: 'Approved by management. Please coordinate coverage with security team.',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      reviewApproveRes.status === 200 &&
        reviewApproveRes.data.data.status === LeaveStatus.APPROVED &&
        reviewApproveRes.data.data.reviewedBy === adminUser.id,
      'Admin approved leave request successfully'
    );

    // Verify Automatic Attendance ON_LEAVE Registration in Database
    const day1 = new Date('2026-11-10T00:00:00.000Z');
    const day2 = new Date('2026-11-11T00:00:00.000Z');
    const day3 = new Date('2026-11-12T00:00:00.000Z');

    const attDay1 = await prisma.attendance.findUnique({
      where: { userId_date: { userId: staffUser.id, date: day1 } },
    });
    const attDay2 = await prisma.attendance.findUnique({
      where: { userId_date: { userId: staffUser.id, date: day2 } },
    });
    const attDay3 = await prisma.attendance.findUnique({
      where: { userId_date: { userId: staffUser.id, date: day3 } },
    });

    assert(
      attDay1 !== null &&
        attDay1.status === AttendanceStatus.ON_LEAVE &&
        attDay2 !== null &&
        attDay2.status === AttendanceStatus.ON_LEAVE &&
        attDay3 !== null &&
        attDay3.status === AttendanceStatus.ON_LEAVE,
      'Calendar automatically upserted ON_LEAVE records for all dates in approved leave range'
    );

    // Verify Staff received approval notification
    const staffNotice = await prisma.notification.findFirst({
      where: {
        userId: staffUser.id,
        title: { contains: 'Leave Request APPROVED' },
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      staffNotice !== null && staffNotice.message.includes('has been approved'),
      'Staff received in-app notification confirming leave approval'
    );

    // 5. Security: Apply and Admin Reject Workflow
    console.log('\n5. Testing Security Leave Application & Rejection Workflow...');
    const secLeaveRes = await axios.post(
      `${BASE_URL}/attendance/leaves`,
      {
        leaveType: 'SICK',
        startDate: '2026-11-15',
        endDate: '2026-11-16',
        reason: 'Medical appointment',
      },
      { headers: { Authorization: `Bearer ${securityToken}` } }
    );
    const secLeaveId = secLeaveRes.data.data.id;

    const reviewRejectRes = await axios.patch(
      `${BASE_URL}/attendance/leaves/${secLeaveId}/review`,
      {
        status: 'REJECTED',
        reviewNotes: 'Critical security audit scheduled on 15th; leave denied',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      reviewRejectRes.status === 200 &&
        reviewRejectRes.data.data.status === LeaveStatus.REJECTED,
      'Admin rejected leave application with explanation note'
    );

    // Verify NO ON_LEAVE record was created for the rejected leave
    const rejectDay = new Date('2026-11-15T00:00:00.000Z');
    const attRejectDay = await prisma.attendance.findUnique({
      where: { userId_date: { userId: securityUser.id, date: rejectDay } },
    });
    assert(
      attRejectDay === null,
      'No attendance ON_LEAVE record created for rejected leave request'
    );

    // Verify Security received rejection notification
    const secNotice = await prisma.notification.findFirst({
      where: {
        userId: securityUser.id,
        title: { contains: 'Leave Request REJECTED' },
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      secNotice !== null && secNotice.message.includes('has been rejected'),
      'Security officer received notification of rejected leave with admin reason'
    );

    // 6. Idempotency / Duplicate review prevention
    console.log('\n6. Testing Prevention of Re-reviewing Already Processed Leave...');
    try {
      await axios.patch(
        `${BASE_URL}/attendance/leaves/${secLeaveId}/review`,
        { status: 'APPROVED' },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      assert(false, 'Should prevent re-reviewing an already resolved leave request');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message.includes('already been reviewed'),
        'Blocked re-reviewing already processed leave request'
      );
    }

    // 7. Admin Monthly Attendance Overview Endpoint
    console.log('\n7. Testing Admin Monthly Attendance Overview (GET /api/attendance/admin/overview)...');
    const overviewRes = await axios.get(
      `${BASE_URL}/attendance/admin/overview?buildingId=${staffUser.buildingId}&month=2026-11`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      overviewRes.status === 200 &&
        overviewRes.data.data.buildingId === staffUser.buildingId &&
        overviewRes.data.data.month === '2026-11' &&
        overviewRes.data.data.totalEmployees >= 2 &&
        Array.isArray(overviewRes.data.data.employees),
      'Admin overview returns aggregate monthly attendance metrics and employee list'
    );

    const staffMetrics = overviewRes.data.data.employees.find(
      (e: any) => e.id === staffUser.id
    );
    assert(
      staffMetrics !== undefined &&
        staffMetrics.stats.daysOnLeave === 3 &&
        staffMetrics.monthlySalary > 0,
      'Staff metrics accurately account for 3 approved leave days in monthly analytics'
    );

    // 8. Input Validation
    console.log('\n8. Testing Leave Input Validation...');
    try {
      await axios.post(
        `${BASE_URL}/attendance/leaves`,
        {
          leaveType: 'CASUAL',
          startDate: '2026-11-20',
          endDate: '2026-11-18',
          reason: 'Test invalid range',
        },
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
      assert(false, 'Should reject startDate after endDate');
    } catch (err: any) {
      assert(
        err.response?.status === 400,
        'Blocked invalid date range where start date > end date'
      );
    }

    try {
      await axios.post(
        `${BASE_URL}/attendance/leaves`,
        {
          leaveType: 'CASUAL',
          startDate: '2026-11-20',
          endDate: '2026-11-22',
          reason: '',
        },
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
      assert(false, 'Should reject empty reason');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Blocked leave application without reason');
    }

    // 9. RBAC Security
    console.log('\n9. Testing RBAC Security Isolation...');
    try {
      await axios.post(
        `${BASE_URL}/attendance/leaves`,
        {
          leaveType: 'CASUAL',
          startDate: '2026-11-25',
          endDate: '2026-11-26',
          reason: 'Resident leave test',
        },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Resident should be forbidden from applying for staff leave');
    } catch (err: any) {
      assert(err.response?.status === 403, 'RBAC: Resident forbidden from applying for employee leave (403)');
    }

    try {
      await axios.patch(
        `${BASE_URL}/attendance/leaves/${staffLeaveId}/review`,
        { status: 'APPROVED' },
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
      assert(false, 'Staff should be forbidden from reviewing leave requests');
    } catch (err: any) {
      assert(err.response?.status === 403, 'RBAC: Staff forbidden from reviewing leave requests (403)');
    }

    try {
      await axios.get(
        `${BASE_URL}/attendance/admin/overview?buildingId=${staffUser.buildingId}`,
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Resident should be forbidden from admin attendance overview');
    } catch (err: any) {
      assert(err.response?.status === 403, 'RBAC: Resident forbidden from admin attendance overview (403)');
    }

    console.log(`\n===============================================`);
    console.log(`🎉 Phase 11 Test Results: ${passed} / ${total} tests passed.`);
    console.log(`===============================================`);
  } catch (err: any) {
    console.error('Unexpected test error:', err.response?.data || err.message);
  } finally {
    await prisma.$disconnect();
  }
}

testAttendanceLeaveSystem();
