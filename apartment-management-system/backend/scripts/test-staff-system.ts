import axios from 'axios';
import prisma from '../src/config/prisma';
import { IssueStatus, NotificationType } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';

async function testStaffSystem() {
  console.log('🧪 Starting Phase 9 Staff System Test Suite...\n');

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
    // 0. Setup: Obtain Staff & Resident tokens
    const staffLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'staff@apartai.com',
      password: 'User@123456',
    });
    const staffToken = staffLoginRes.data.data.token;
    const staffUser = staffLoginRes.data.data.user;

    const residentLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'resident@apartai.com',
      password: 'User@123456',
    });
    const residentToken = residentLoginRes.data.data.token;

    // Reset today's attendance for deterministic testing
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    await prisma.attendance.deleteMany({
      where: { userId: staffUser.id, date: today },
    });

    // 1. Test GET /api/attendance/staff/overview
    console.log('1. Testing GET /api/attendance/staff/overview...');
    const overviewRes = await axios.get(`${BASE_URL}/attendance/staff/overview`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(
      overviewRes.status === 200 &&
        overviewRes.data.data.profile.email === 'staff@apartai.com' &&
        overviewRes.data.data.profile.designation.includes('Technician') &&
        overviewRes.data.data.profile.assignedShift === 'MORNING' &&
        overviewRes.data.data.tasks !== undefined,
      'Staff overview returns staff profile, assigned shift, and task boards'
    );

    // 2. Test Staff Punch-In (POST /api/attendance/check-in)
    console.log('\n2. Testing Staff Shift Punch-In...');
    const checkInRes = await axios.post(
      `${BASE_URL}/attendance/check-in`,
      { notes: 'Shift started: routine inspection scheduled' },
      { headers: { Authorization: `Bearer ${staffToken}` } }
    );
    assert(
      checkInRes.status === 201 &&
        checkInRes.data.data.status === 'PRESENT' &&
        checkInRes.data.data.checkIn !== null &&
        checkInRes.data.data.shift === 'MORNING',
      'Staff punched in successfully with status PRESENT and assigned shift'
    );

    // Verify in database: Attendance record exists
    const dbAttendance = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: staffUser.id,
          date: today,
        },
      },
    });
    assert(
      dbAttendance !== null && dbAttendance.checkIn !== null,
      'Database attendance record created with checkIn timestamp'
    );

    // Verify Audit Log: CHECK_IN recorded
    const checkInAudit = await prisma.auditLog.findFirst({
      where: {
        userId: staffUser.id,
        action: 'CHECK_IN',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      checkInAudit !== null && checkInAudit.resource === 'Attendance',
      'Audit log recorded for CHECK_IN action'
    );

    // 3. Test Duplicate Punch-In Prevention
    console.log('\n3. Testing Duplicate Punch-In Prevention...');
    try {
      await axios.post(
        `${BASE_URL}/attendance/check-in`,
        { notes: 'Trying second punch in' },
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
      assert(false, 'Duplicate punch in should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('already checked in for today'),
        'Duplicate punch-in blocked with 400 error'
      );
    }

    // 4. Test Staff Punch-Out (POST /api/attendance/check-out)
    console.log('\n4. Testing Staff Shift Punch-Out...');
    const checkOutRes = await axios.post(
      `${BASE_URL}/attendance/check-out`,
      { notes: 'Shift finished: all work orders inspected' },
      { headers: { Authorization: `Bearer ${staffToken}` } }
    );
    assert(
      checkOutRes.status === 200 &&
        checkOutRes.data.data.checkOut !== null &&
        typeof checkOutRes.data.data.totalHours === 'number' &&
        checkOutRes.data.data.totalHours > 0,
      'Staff punched out successfully with calculated total working hours'
    );

    // Verify in database: Attendance checkOut timestamp updated
    const dbCheckOut = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: staffUser.id,
          date: today,
        },
      },
    });
    assert(
      dbCheckOut?.checkOut !== null && (dbCheckOut?.totalHours || 0) > 0,
      'Database attendance record updated with checkOut timestamp and totalHours'
    );

    // Verify Audit Log: CHECK_OUT recorded
    const checkOutAudit = await prisma.auditLog.findFirst({
      where: {
        userId: staffUser.id,
        action: 'CHECK_OUT',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      checkOutAudit !== null && checkOutAudit.resource === 'Attendance',
      'Audit log recorded for CHECK_OUT action'
    );

    // 5. Test Duplicate Punch-Out Prevention
    console.log('\n5. Testing Duplicate Punch-Out Prevention...');
    try {
      await axios.post(
        `${BASE_URL}/attendance/check-out`,
        { notes: 'Trying second punch out' },
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
      assert(false, 'Duplicate punch out should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('already checked out for today'),
        'Duplicate punch-out blocked with 400 error'
      );
    }

    // 6. Test GET /api/attendance/history
    console.log('\n6. Testing Attendance History...');
    const historyRes = await axios.get(`${BASE_URL}/attendance/history`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(
      historyRes.status === 200 &&
        Array.isArray(historyRes.data.data) &&
        historyRes.data.data.length >= 1,
      'Attendance history returns recorded punch logs'
    );

    // 7. Test Maintenance Work Order Resolution (PUT /api/attendance/staff/tasks/:issueId)
    console.log('\n7. Testing Maintenance Work Order Status & Resolution...');
    // Find an issue assigned to staff member
    let staffIssue = await prisma.issue.findFirst({
      where: { assignedToId: staffUser.id },
      include: { reporter: true },
    });

    if (!staffIssue) {
      // Create one if none assigned
      const bldA = await prisma.building.findUnique({ where: { code: 'BLD-A' } });
      const flat = await prisma.flat.findFirst({ where: { buildingId: bldA!.id } });
      const resident = await prisma.user.findFirst({ where: { role: 'RESIDENT' } });
      staffIssue = await prisma.issue.create({
        data: {
          title: 'Bathroom pipe faucet leak',
          description: 'Water leaking steadily from mixer valve',
          category: 'PLUMBING',
          priority: 'HIGH',
          status: IssueStatus.IN_PROGRESS,
          buildingId: bldA!.id,
          flatId: flat!.id,
          reporterId: resident!.id,
          assignedToId: staffUser.id,
        },
        include: { reporter: true },
      });
    }

    const resolveRes = await axios.put(
      `${BASE_URL}/attendance/staff/tasks/${staffIssue.id}`,
      {
        status: IssueStatus.RESOLVED,
        resolution: 'Replaced cartridge and sealed joints. Tested at full water pressure.',
      },
      {
        headers: { Authorization: `Bearer ${staffToken}` },
      }
    );
    assert(
      resolveRes.status === 200 &&
        resolveRes.data.data.status === 'RESOLVED' &&
        resolveRes.data.data.resolution?.includes('Replaced cartridge'),
      'Staff successfully resolved maintenance task with resolution notes'
    );

    // Verify DB: Issue updated to RESOLVED with resolvedAt
    const dbResolvedIssue = await prisma.issue.findUnique({
      where: { id: staffIssue.id },
    });
    assert(
      dbResolvedIssue?.status === IssueStatus.RESOLVED && dbResolvedIssue.resolvedAt !== null,
      'Database issue updated to RESOLVED with timestamp'
    );

    // Verify Resident Notification: Resident received COMPLAINT_UPDATE notification
    const residentNotif = await prisma.notification.findFirst({
      where: {
        userId: staffIssue.reporterId,
        type: NotificationType.COMPLAINT_UPDATE,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      residentNotif !== null && residentNotif.title.includes('RESOLVED'),
      'Resident received in-app notification of resolved maintenance ticket'
    );

    // Verify Audit Log: UPDATE_ISSUE_STATUS recorded
    const issueAudit = await prisma.auditLog.findFirst({
      where: {
        userId: staffUser.id,
        action: 'UPDATE_ISSUE_STATUS',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      issueAudit !== null && issueAudit.resource === 'Issue',
      'Audit log recorded for UPDATE_ISSUE_STATUS action'
    );

    // 8. Test RBAC Protection: Resident blocked from Staff endpoints
    console.log('\n8. Testing RBAC security guards on Staff endpoints...');
    try {
      await axios.post(
        `${BASE_URL}/attendance/check-in`,
        { notes: 'Resident trying to punch in' },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Resident should not be able to punch attendance');
    } catch (err: any) {
      assert(
        err.response?.status === 403 &&
          err.response?.data?.message?.includes('Forbidden'),
        'Resident attendance punch blocked with 403 Forbidden'
      );
    }

    try {
      await axios.get(`${BASE_URL}/attendance/staff/overview`, {
        headers: { Authorization: `Bearer ${residentToken}` },
      });
      assert(false, 'Resident should not access staff overview');
    } catch (err: any) {
      assert(
        err.response?.status === 403 &&
          err.response?.data?.message?.includes('Forbidden'),
        'Resident access to staff overview blocked with 403 Forbidden'
      );
    }

    console.log(`\n===============================================`);
    console.log(`🎉 Test Results: ${passed} / ${total} tests passed.`);
    console.log(`===============================================`);
  } catch (err: any) {
    console.error('Unexpected test error:', err.response?.data || err.message);
  } finally {
    await prisma.$disconnect();
  }
}

testStaffSystem();
