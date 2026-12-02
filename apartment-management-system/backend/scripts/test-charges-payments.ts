import axios from 'axios';
import prisma from '../src/config/prisma';
import { ChargeStatus, ChargeType, PaymentStatus, Role } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';

async function testChargesPaymentsModule() {
  console.log('🧪 Starting Phase 12 Charges & Payments Module Test Suite...\n');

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
    // 0. Setup: Authenticate Admin, Resident, and Staff
    console.log('0. Authenticating test users...');
    const adminLoginRes = await axios.post(`${BASE_URL}/auth/admin/login`, {
      email: 'admin@apartai.com',
      password: 'Admin@123456',
    });
    const adminToken = adminLoginRes.data.data.token;
    const adminUser = adminLoginRes.data.data.user;

    const residentLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'resident@apartai.com',
      password: 'User@123456',
    });
    const residentToken = residentLoginRes.data.data.token;
    const residentUser = residentLoginRes.data.data.user;

    const staffLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'staff@apartai.com',
      password: 'User@123456',
    });
    const staffToken = staffLoginRes.data.data.token;

    // Fetch building ID for Tower A
    const building = await prisma.building.findFirst({
      where: { code: 'BLD-A' },
      include: { flats: true },
    });

    if (!building) {
      throw new Error('Default building BLD-A not found in database');
    }

    const buildingId = building.id;
    const totalFlatsCount = building.flats.length;

    // Clean up any previous test charges with title containing [PHASE12_TEST]
    const existingTestCharges = await prisma.charge.findMany({
      where: {
        title: { contains: '[PHASE12_TEST]' },
      },
      select: { id: true },
    });

    if (existingTestCharges.length > 0) {
      const chargeIds = existingTestCharges.map((c) => c.id);
      await prisma.payment.deleteMany({ where: { chargeId: { in: chargeIds } } });
      await prisma.charge.deleteMany({ where: { id: { in: chargeIds } } });
    }

    // -------------------------------------------------------------------------
    // TEST 1: Admin Bulk Generation (FIXED amount)
    // -------------------------------------------------------------------------
    console.log('\n1. Testing Bulk Maintenance Generation (FIXED amount)...');
    const fixedTitle = '[PHASE12_TEST] Annual Clubhouse Assessment 2026';
    const fixedAmount = 2500;
    const fixedDueDate = '2026-10-31';

    const bulkFixedRes = await axios.post(
      `${BASE_URL}/payments/admin/bulk-generate`,
      {
        buildingId,
        title: fixedTitle,
        type: 'MAINTENANCE',
        amount: fixedAmount,
        dueDate: fixedDueDate,
        billingMode: 'FIXED',
        targetFilter: 'ALL',
        description: 'Standard fixed clubhouse maintenance levy',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      bulkFixedRes.status === 201 &&
        bulkFixedRes.data.success === true &&
        bulkFixedRes.data.data.count === totalFlatsCount &&
        bulkFixedRes.data.data.totalAmount === totalFlatsCount * fixedAmount,
      'Admin generated fixed-rate bulk charges across all flats in Tower A'
    );

    // Verify notifications created for residents
    const bulkNotification = await prisma.notification.findFirst({
      where: {
        userId: residentUser.id,
        title: { contains: 'Maintenance Bill: Rs. 2,500' },
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      bulkNotification !== null,
      'Resident received payment reminder notification for bulk fixed charge'
    );

    // -------------------------------------------------------------------------
    // TEST 2: Admin Bulk Generation (PER_SQFT mode)...
    // -------------------------------------------------------------------------
    console.log('\n2. Testing Bulk Maintenance Generation (PER_SQFT mode)...');
    const sqftTitle = '[PHASE12_TEST] Water & Sanitation Reserve Fund';
    const ratePerSqft = 2.5;
    const sqftDueDate = '2026-11-15';

    const bulkSqftRes = await axios.post(
      `${BASE_URL}/payments/admin/bulk-generate`,
      {
        buildingId,
        title: sqftTitle,
        type: 'WATER',
        amount: ratePerSqft,
        dueDate: sqftDueDate,
        billingMode: 'PER_SQFT',
        targetFilter: 'ALL',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      bulkSqftRes.status === 201 &&
        bulkSqftRes.data.success === true &&
        bulkSqftRes.data.data.count === totalFlatsCount,
      'Admin generated per-sqft bulk charges across all flats'
    );

    // Verify per-sqft calculation for flat A-101
    const residentFlat = await prisma.flat.findFirst({
      where: {
        buildingId,
        residents: { some: { userId: residentUser.id } },
      },
    });

    const expectedSqftAmount =
      Math.round(ratePerSqft * (residentFlat?.areaSqFt || 1000) * 100) / 100;

    const sqftChargeA101 = await prisma.charge.findFirst({
      where: {
        flatId: residentFlat?.id,
        title: sqftTitle,
      },
    });

    assert(
      sqftChargeA101 !== null && Number(sqftChargeA101.amount) === expectedSqftAmount,
      `Per-sqft calculation verified correctly (${residentFlat?.areaSqFt} sq.ft. * Rs. ${ratePerSqft} = Rs. ${expectedSqftAmount})`
    );

    // -------------------------------------------------------------------------
    // TEST 3: Duplicate Billing Prevention
    // -------------------------------------------------------------------------
    console.log('\n3. Testing Duplicate Billing Prevention...');
    let duplicateRejected = false;
    try {
      await axios.post(
        `${BASE_URL}/payments/admin/bulk-generate`,
        {
          buildingId,
          title: fixedTitle,
          type: 'MAINTENANCE',
          amount: fixedAmount,
          dueDate: fixedDueDate,
          billingMode: 'FIXED',
          targetFilter: 'ALL',
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
    } catch (err: any) {
      if (
        err.response?.status === 400 &&
        err.response?.data?.message?.includes('already been billed')
      ) {
        duplicateRejected = true;
      }
    }
    assert(
      duplicateRejected,
      'Duplicate bulk generation for identical title rejected with HTTP 400'
    );

    // -------------------------------------------------------------------------
    // TEST 4: Society Financial Ledger & Analytics Overview
    // -------------------------------------------------------------------------
    console.log('\n4. Testing Society Financial Ledger & Analytics Overview...');
    const overviewRes = await axios.get(
      `${BASE_URL}/payments/admin/overview?buildingId=${buildingId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    const metrics = overviewRes.data.data.metrics;
    assert(
      overviewRes.status === 200 &&
        overviewRes.data.success === true &&
        metrics.totalBilledAmount > 0 &&
        metrics.totalPendingAmount > 0 &&
        metrics.pendingCount >= totalFlatsCount * 2,
      'Financial overview accurately aggregated total billed, pending amounts, and pending count'
    );

    // Test search filter
    const searchRes = await axios.get(
      `${BASE_URL}/payments/admin/overview?buildingId=${buildingId}&searchQuery=A-101`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const searchCharges = searchRes.data.data.charges;
    const allMatchesA101 = searchCharges.every((c: any) => c.flatNumber === 'A-101');
    assert(
      searchRes.status === 200 && searchCharges.length > 0 && allMatchesA101,
      'Ledger search query correctly filtered charges belonging to unit A-101'
    );

    // Test type filter
    const typeRes = await axios.get(
      `${BASE_URL}/payments/admin/overview?buildingId=${buildingId}&type=WATER`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const waterCharges = typeRes.data.data.charges;
    const allWater = waterCharges.every((c: any) => c.type === 'WATER');
    assert(
      typeRes.status === 200 && waterCharges.length > 0 && allWater,
      'Ledger charge type filter correctly isolated WATER utility charges'
    );

    // -------------------------------------------------------------------------
    // TEST 5: Resident Settlement & Ledger Reconciliation
    // -------------------------------------------------------------------------
    console.log('\n5. Testing Resident Settlement & Payment Reconciliation...');
    const residentChargesRes = await axios.get(`${BASE_URL}/payments/my-charges`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });

    const targetCharge = residentChargesRes.data.data.pendingCharges.find(
      (c: any) => c.title === fixedTitle
    );

    assert(
      targetCharge !== undefined && targetCharge.status === ChargeStatus.PENDING,
      'Resident successfully viewed pending bulk charge on personal portal'
    );

    const payRes = await axios.post(
      `${BASE_URL}/payments/pay`,
      {
        chargeId: targetCharge.id,
        paymentMethod: 'UPI',
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );

    assert(
      payRes.status === 201 &&
        payRes.data.success === true &&
        payRes.data.data.status === 'PAID' &&
        payRes.data.data.paymentMethod === 'UPI',
      'Resident settled bulk maintenance charge via simulated UPI gateway'
    );

    // Verify admin financial metrics reflect payment
    const updatedOverviewRes = await axios.get(
      `${BASE_URL}/payments/admin/overview?buildingId=${buildingId}`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const updatedMetrics = updatedOverviewRes.data.data.metrics;
    assert(
      updatedMetrics.totalCollectedAmount >= fixedAmount &&
        updatedMetrics.paidCount >= 1 &&
        updatedMetrics.collectionRate > 0,
      `Ledger collection rate dynamically recalculated to ${updatedMetrics.collectionRate}%`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Overdue Scan & Late Fee Penalty Assessment
    // -------------------------------------------------------------------------
    console.log('\n6. Testing Overdue Scan & Late Fee Assessment...');
    // Create an overdue charge in the past for unit A-101
    const pastDueDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000); // 5 days ago
    const overdueCharge = await prisma.charge.create({
      data: {
        buildingId,
        flatId: residentFlat!.id,
        type: ChargeType.OTHER,
        title: '[PHASE12_TEST] Security Surcharge Past Due',
        description: 'Overdue security assessment for late fee testing',
        amount: 1000,
        dueDate: pastDueDate,
        status: ChargeStatus.PENDING,
      },
    });

    const scanRes = await axios.post(
      `${BASE_URL}/payments/admin/scan-overdue`,
      {
        buildingId,
        applyLateFee: true,
        lateFeePercentage: 10, // 10% late fee = 100
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      scanRes.status === 200 &&
        scanRes.data.success === true &&
        scanRes.data.data.scannedOverdueCount >= 1 &&
        scanRes.data.data.lateFeesCount >= 1,
      'Admin scanned overdue invoices and generated automatic late fee penalties'
    );

    // Verify overdue charge status updated
    const refreshedOverdueCharge = await prisma.charge.findUnique({
      where: { id: overdueCharge.id },
    });
    assert(
      refreshedOverdueCharge?.status === ChargeStatus.OVERDUE,
      'Past-due invoice status transitioned to OVERDUE'
    );

    // Verify late fee charge record created
    const lateFeeCharge = await prisma.charge.findFirst({
      where: {
        flatId: residentFlat!.id,
        title: 'Late Fee: [PHASE12_TEST] Security Surcharge Past Due',
      },
    });
    assert(
      lateFeeCharge !== null &&
        lateFeeCharge.type === ChargeType.LATE_FEE &&
        Number(lateFeeCharge.amount) === 100,
      'Calculated late fee penalty record created (10% of Rs. 1,000 = Rs. 100)'
    );

    // -------------------------------------------------------------------------
    // TEST 7: Administrative Charge Waiving
    // -------------------------------------------------------------------------
    console.log('\n7. Testing Administrative Charge Waiving...');
    const waiveRes = await axios.patch(
      `${BASE_URL}/payments/admin/charges/${lateFeeCharge!.id}/waive`,
      {
        reason: 'Management Committee courtesy waiver for first-time occurrence',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    assert(
      waiveRes.status === 200 &&
        waiveRes.data.success === true &&
        waiveRes.data.data.status === ChargeStatus.CANCELLED,
      'Admin successfully waived late fee penalty with audit justification'
    );

    // Verify resident cannot pay a waived charge
    let payWaivedRejected = false;
    try {
      await axios.post(
        `${BASE_URL}/payments/pay`,
        {
          chargeId: lateFeeCharge!.id,
          paymentMethod: 'UPI',
        },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
    } catch (err: any) {
      if (
        err.response?.status === 400 &&
        err.response?.data?.message?.includes('waived or cancelled')
      ) {
        payWaivedRejected = true;
      }
    }
    assert(
      payWaivedRejected,
      'Resident payment on waived/cancelled charge blocked with HTTP 400'
    );

    // Verify cannot waive an already paid charge
    let waivePaidRejected = false;
    try {
      await axios.patch(
        `${BASE_URL}/payments/admin/charges/${targetCharge.id}/waive`,
        {
          reason: 'Attempting invalid waiver on settled invoice',
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
    } catch (err: any) {
      if (
        err.response?.status === 400 &&
        err.response?.data?.message?.includes('already been settled')
      ) {
        waivePaidRejected = true;
      }
    }
    assert(
      waivePaidRejected,
      'Attempting to waive an already settled/paid charge rejected with HTTP 400'
    );

    // Verify WAIVE_CHARGE audit log
    const waiveAudit = await prisma.auditLog.findFirst({
      where: {
        action: 'WAIVE_CHARGE',
        resourceId: lateFeeCharge!.id,
      },
    });
    assert(
      waiveAudit !== null,
      'WAIVE_CHARGE action logged in immutable society audit trail'
    );

    // -------------------------------------------------------------------------
    // TEST 8: RBAC & Permission Enforcement
    // -------------------------------------------------------------------------
    console.log('\n8. Testing RBAC Security & Role Boundaries...');
    // Resident cannot bulk generate charges
    let residentBulkBlocked = false;
    try {
      await axios.post(
        `${BASE_URL}/payments/admin/bulk-generate`,
        {
          buildingId,
          title: '[UNAUTHORIZED] Charge',
          type: 'MAINTENANCE',
          amount: 500,
          dueDate: '2026-12-31',
          billingMode: 'FIXED',
          targetFilter: 'ALL',
        },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 403) residentBulkBlocked = true;
    }
    assert(residentBulkBlocked, 'Resident blocked from bulk charge generation (HTTP 403)');

    // Staff cannot scan overdue charges
    let staffScanBlocked = false;
    try {
      await axios.post(
        `${BASE_URL}/payments/admin/scan-overdue`,
        { buildingId },
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 403) staffScanBlocked = true;
    }
    assert(staffScanBlocked, 'Staff blocked from scanning overdue charges (HTTP 403)');

    // Resident cannot access admin overview
    let residentOverviewBlocked = false;
    try {
      await axios.get(
        `${BASE_URL}/payments/admin/overview?buildingId=${buildingId}`,
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 403) residentOverviewBlocked = true;
    }
    assert(residentOverviewBlocked, 'Resident blocked from viewing society financial ledger (HTTP 403)');

    // Staff cannot waive charges
    let staffWaiveBlocked = false;
    try {
      await axios.patch(
        `${BASE_URL}/payments/admin/charges/${overdueCharge.id}/waive`,
        { reason: 'Unauthorized staff waiver' },
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
    } catch (err: any) {
      if (err.response?.status === 403) staffWaiveBlocked = true;
    }
    assert(staffWaiveBlocked, 'Staff blocked from waiving society charges (HTTP 403)');

    // Clean up test records
    console.log('\nCleaning up Phase 12 test records...');
    const cleanupCharges = await prisma.charge.findMany({
      where: { title: { contains: '[PHASE12_TEST]' } },
      select: { id: true },
    });
    const cIds = cleanupCharges.map((c) => c.id);
    await prisma.payment.deleteMany({ where: { chargeId: { in: cIds } } });
    await prisma.charge.deleteMany({ where: { id: { in: cIds } } });

    console.log(`\n========================================`);
    console.log(`Phase 12 Test Results: ${passed}/${total} Passed`);
    console.log(`========================================\n`);

    if (passed === total) {
      console.log('🎉 ALL PHASE 12 CHARGES & PAYMENTS TESTS PASSED!');
    } else {
      process.exit(1);
    }
  } catch (error: any) {
    console.error('Fatal error running Phase 12 test suite:', error.response?.data || error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

testChargesPaymentsModule();
