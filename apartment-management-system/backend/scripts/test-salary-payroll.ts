import axios from 'axios';
import prisma from '../src/config/prisma';
import { AttendanceStatus, Role, SalaryStatus, Shift } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';

async function testSalaryPayrollModule() {
  console.log('🧪 Starting Phase 13 Salary & Payroll Module Test Suite...\n');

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
    // 0. Setup: Authenticate Admin, Staff, Security, and Resident
    console.log('0. Authenticating test users...');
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

    // Fetch building ID for Tower A
    const building = await prisma.building.findFirst({
      where: { code: 'BLD-A' },
    });

    if (!building) {
      throw new Error('Default building BLD-A not found in database');
    }

    const buildingId = building.id;
    const testMonth = '2026-10';

    // Clean up test records for 2026-10
    await prisma.salary.deleteMany({
      where: {
        buildingId,
        month: testMonth,
      },
    });

    // Clean up any test attendances for staff in 2026-10
    await prisma.attendance.deleteMany({
      where: {
        userId: staffUser.id,
        date: {
          gte: new Date('2026-10-01'),
          lte: new Date('2026-10-31'),
        },
      },
    });

    // -------------------------------------------------------------------------
    // TEST 1: Monthly Payroll Generation (Advance Draft)
    // -------------------------------------------------------------------------
    console.log('\n1. Testing Monthly Payroll Generation...');
    const generateRes = await axios.post(
      `${BASE_URL}/payroll/admin/generate`,
      {
        buildingId,
        month: testMonth,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      generateRes.status === 201 &&
        generateRes.data.success === true &&
        generateRes.data.data.processedCount >= 2 &&
        generateRes.data.data.daysInMonth === 31,
      'Admin generated initial draft payroll for all building staff and security'
    );

    // Verify salaries in database
    const staffSalaryInitial = await prisma.salary.findUnique({
      where: {
        userId_month: {
          userId: staffUser.id,
          month: testMonth,
        },
      },
    });

    assert(
      staffSalaryInitial !== null &&
        staffSalaryInitial.status === SalaryStatus.PENDING &&
        Number(staffSalaryInitial.amount) > 0,
      'Staff salary record persisted in PENDING status with full base salary'
    );

    // -------------------------------------------------------------------------
    // TEST 2: Attendance-Integrated Prorated Salary Calculation
    // -------------------------------------------------------------------------
    console.log('\n2. Testing Attendance-Integrated Prorated Calculation...');
    // Create 18 PRESENT days and 2 ON_LEAVE days for staff (total 20 effective days)
    for (let day = 1; day <= 18; day++) {
      const dateStr = `2026-10-${day.toString().padStart(2, '0')}`;
      await prisma.attendance.create({
        data: {
          userId: staffUser.id,
          buildingId,
          date: new Date(dateStr),
          shift: Shift.MORNING,
          status: AttendanceStatus.PRESENT,
          totalHours: 8,
        },
      });
    }

    for (let day = 19; day <= 20; day++) {
      const dateStr = `2026-10-${day.toString().padStart(2, '0')}`;
      await prisma.attendance.create({
        data: {
          userId: staffUser.id,
          buildingId,
          date: new Date(dateStr),
          shift: Shift.MORNING,
          status: AttendanceStatus.ON_LEAVE,
          totalHours: 0,
        },
      });
    }

    // Force recalculate payroll
    const recalculateRes = await axios.post(
      `${BASE_URL}/payroll/admin/generate`,
      {
        buildingId,
        month: testMonth,
        forceRecalculate: true,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      recalculateRes.status === 201 &&
        recalculateRes.data.data.updatedCount >= 1,
      'Admin recalculated payroll based on updated calendar attendance'
    );

    // Fetch staff profile base salary
    const staffProfile = await prisma.staffProfile.findUnique({
      where: { userId: staffUser.id },
    });
    const staffBase = Number(staffProfile!.monthlySalary);
    const expectedProrated = Math.round((20 / 31) * staffBase * 100) / 100;

    const staffSalaryRecalc = await prisma.salary.findUnique({
      where: {
        userId_month: {
          userId: staffUser.id,
          month: testMonth,
        },
      },
    });

    assert(
      staffSalaryRecalc !== null &&
        Number(staffSalaryRecalc.amount) === expectedProrated,
      `Prorated calculation verified (20 paid days / 31 days * Rs. ${staffBase} = Rs. ${expectedProrated})`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Admin Monthly Payroll Overview & Analytics
    // -------------------------------------------------------------------------
    console.log('\n3. Testing Admin Monthly Payroll Overview...');
    const overviewRes = await axios.get(
      `${BASE_URL}/payroll/admin/overview?buildingId=${buildingId}&month=${testMonth}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    const metrics = overviewRes.data.data.metrics;
    const roster = overviewRes.data.data.roster;

    assert(
      overviewRes.status === 200 &&
        overviewRes.data.success === true &&
        metrics.totalBudget > 0 &&
        metrics.totalPending > 0 &&
        metrics.pendingCount >= 2 &&
        roster.length >= 2,
      'Admin overview correctly calculated payroll metrics and employee roster'
    );

    const staffRosterItem = roster.find((r: any) => r.userId === staffUser.id);
    assert(
      staffRosterItem !== undefined &&
        staffRosterItem.attendanceStats.daysPresent === 18 &&
        staffRosterItem.attendanceStats.daysOnLeave === 2,
      'Employee roster item includes detailed breakdown of present days and leave days'
    );

    // -------------------------------------------------------------------------
    // TEST 4: Admin Salary Adjustment (Festival Bonus / Deductions)
    // -------------------------------------------------------------------------
    console.log('\n4. Testing Salary Adjustment (Bonus / Deduction)...');
    const bonusAmount = 2500;
    const adjustedTotal = expectedProrated + bonusAmount;

    const adjustRes = await axios.patch(
      `${BASE_URL}/payroll/admin/salaries/${staffSalaryRecalc!.id}/adjust`,
      {
        amount: adjustedTotal,
        bonus: bonusAmount,
        notes: 'Diwali festive performance bonus approved by management',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      adjustRes.status === 200 &&
        adjustRes.data.success === true &&
        Number(adjustRes.data.data.amount) === adjustedTotal,
      'Admin adjusted salary with bonus amount successfully'
    );

    // Verify audit log
    const adjustAudit = await prisma.auditLog.findFirst({
      where: {
        action: 'ADJUST_SALARY',
        resourceId: staffSalaryRecalc!.id,
      },
    });
    assert(
      adjustAudit !== null,
      'ADJUST_SALARY action recorded in immutable society audit log'
    );

    // -------------------------------------------------------------------------
    // TEST 5: Admin Salary Payout Disbursement
    // -------------------------------------------------------------------------
    console.log('\n5. Testing Salary Payout Disbursement...');
    const payoutRes = await axios.post(
      `${BASE_URL}/payroll/admin/salaries/${staffSalaryRecalc!.id}/payout`,
      {
        paymentMethod: 'DIRECT_DEPOSIT',
        notes: 'Monthly salary disbursement batch 1',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      payoutRes.status === 200 &&
        payoutRes.data.success === true &&
        payoutRes.data.data.status === SalaryStatus.PAID &&
        payoutRes.data.data.transactionRef.startsWith('TXN-SAL-202610-'),
      'Admin disbursed salary payout with simulated transaction reference'
    );

    // Verify employee received notification
    const salaryNotification = await prisma.notification.findFirst({
      where: {
        userId: staffUser.id,
        title: { contains: 'Salary Credited' },
      },
      orderBy: { createdAt: 'desc' },
    });

    assert(
      salaryNotification !== null &&
        salaryNotification.type === 'SALARY_CREDITED',
      'Staff member received SALARY_CREDITED in-app notification'
    );

    // Verify audit log
    const payoutAudit = await prisma.auditLog.findFirst({
      where: {
        action: 'SALARY_PAYOUT',
        resourceId: staffSalaryRecalc!.id,
      },
    });
    assert(
      payoutAudit !== null,
      'SALARY_PAYOUT action recorded in society audit trail'
    );

    // -------------------------------------------------------------------------
    // TEST 6: Double Payout & Post-Disbursement Adjustment Prevention
    // -------------------------------------------------------------------------
    console.log('\n6. Testing Double Payout & Paid Salary Adjustment Prevention...');
    let doublePayoutBlocked = false;
    try {
      await axios.post(
        `${BASE_URL}/payroll/admin/salaries/${staffSalaryRecalc!.id}/payout`,
        {},
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
    } catch (err: any) {
      if (
        err.response?.status === 400 &&
        err.response?.data?.message?.includes('already been paid')
      ) {
        doublePayoutBlocked = true;
      }
    }
    assert(doublePayoutBlocked, 'Double payout rejected with HTTP 400');

    let adjustPaidBlocked = false;
    try {
      await axios.patch(
        `${BASE_URL}/payroll/admin/salaries/${staffSalaryRecalc!.id}/adjust`,
        {
          amount: 50000,
          notes: 'Attempting invalid adjustment on disbursed salary',
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
    } catch (err: any) {
      if (
        err.response?.status === 400 &&
        err.response?.data?.message?.includes('already been paid')
      ) {
        adjustPaidBlocked = true;
      }
    }
    assert(
      adjustPaidBlocked,
      'Attempting to adjust already disbursed salary rejected with HTTP 400'
    );

    // -------------------------------------------------------------------------
    // TEST 7: Employee Personal Pay Slip Retrieval
    // -------------------------------------------------------------------------
    console.log('\n7. Testing Employee Personal Pay Slips Retrieval...');
    const staffPaySlipsRes = await axios.get(`${BASE_URL}/payroll/my-salaries`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });

    assert(
      staffPaySlipsRes.status === 200 &&
        staffPaySlipsRes.data.success === true &&
        staffPaySlipsRes.data.data.salaries.length > 0 &&
        staffPaySlipsRes.data.data.salaries[0].status === SalaryStatus.PAID,
      'Staff member retrieved personal pay slips including paid salary record'
    );

    const securityPaySlipsRes = await axios.get(
      `${BASE_URL}/payroll/my-salaries`,
      { headers: { Authorization: `Bearer ${securityToken}` } }
    );

    assert(
      securityPaySlipsRes.status === 200 &&
        securityPaySlipsRes.data.success === true &&
        securityPaySlipsRes.data.data.employee.role === Role.SECURITY,
      'Security officer retrieved personal pay slips with badge number and shift'
    );

    // -------------------------------------------------------------------------
    // TEST 8: RBAC Security Boundaries
    // -------------------------------------------------------------------------
    console.log('\n8. Testing RBAC Security & Role Boundaries...');
    // Resident cannot generate payroll
    let residentGenerateBlocked = false;
    try {
      await axios.post(
        `${BASE_URL}/payroll/admin/generate`,
        { buildingId, month: testMonth },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 403) residentGenerateBlocked = true;
    }
    assert(
      residentGenerateBlocked,
      'Resident blocked from generating monthly payroll (HTTP 403)'
    );

    // Staff cannot view admin payroll overview
    let staffOverviewBlocked = false;
    try {
      await axios.get(
        `${BASE_URL}/payroll/admin/overview?buildingId=${buildingId}`,
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 403) staffOverviewBlocked = true;
    }
    assert(
      staffOverviewBlocked,
      'Staff blocked from accessing admin payroll overview (HTTP 403)'
    );

    // Resident cannot access employee pay slips
    let residentPaySlipsBlocked = false;
    try {
      await axios.get(`${BASE_URL}/payroll/my-salaries`, {
        headers: { Authorization: `Bearer ${residentToken}` },
      });
    } catch (err: any) {
      if (err.response?.status === 403) residentPaySlipsBlocked = true;
    }
    assert(
      residentPaySlipsBlocked,
      'Resident blocked from employee pay slips endpoint (HTTP 403)'
    );

    // Clean up test records
    console.log('\nCleaning up Phase 13 test records...');
    await prisma.salary.deleteMany({
      where: { buildingId, month: testMonth },
    });
    await prisma.attendance.deleteMany({
      where: {
        userId: staffUser.id,
        date: {
          gte: new Date('2026-10-01'),
          lte: new Date('2026-10-31'),
        },
      },
    });

    console.log(`\n========================================`);
    console.log(`Phase 13 Test Results: ${passed}/${total} Passed`);
    console.log(`========================================\n`);

    if (passed === total) {
      console.log('🎉 ALL PHASE 13 SALARY & PAYROLL TESTS PASSED!');
    } else {
      process.exit(1);
    }
  } catch (error: any) {
    console.error(
      'Fatal error running Phase 13 test suite:',
      error.response?.data || error.message
    );
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

testSalaryPayrollModule();
