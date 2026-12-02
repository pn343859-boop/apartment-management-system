import axios from 'axios';
import prisma from '../src/config/prisma';
import { ChargeType, ChargeStatus, NotificationType } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';

async function testResidentSystem() {
  console.log('🧪 Starting Phase 8 Resident System Test Suite...\n');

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
    // 0. Setup: Obtain Admin & Resident tokens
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

    const flatA101 = await prisma.flat.findFirst({
      where: { flatNumber: 'A-101' },
      include: { building: true },
    });

    const flatB101 = await prisma.flat.findFirst({
      where: { flatNumber: 'B-101' },
      include: { building: true },
    });

    // 1. Test GET /api/flats/my-flat
    console.log('1. Testing GET /api/flats/my-flat...');
    const myFlatRes = await axios.get(`${BASE_URL}/flats/my-flat`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      myFlatRes.status === 200 &&
        myFlatRes.data.data.flatNumber === 'A-101' &&
        myFlatRes.data.data.building.code === 'BLD-A' &&
        Array.isArray(myFlatRes.data.data.coResidents),
      'Resident can fetch assigned flat details and co-residents'
    );

    // 2. Test GET /api/flats/my-overview
    console.log('\n2. Testing GET /api/flats/my-overview...');
    const overviewRes = await axios.get(`${BASE_URL}/flats/my-overview`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      overviewRes.status === 200 &&
        overviewRes.data.data.unit.flatNumber === 'A-101' &&
        overviewRes.data.data.financials !== undefined &&
        Array.isArray(overviewRes.data.data.deliveries) &&
        Array.isArray(overviewRes.data.data.notices) &&
        Array.isArray(overviewRes.data.data.issues),
      'Resident overview returns aggregated unit, financial, package, and notice data'
    );

    // 3. Test GET /api/payments/my-charges
    console.log('\n3. Testing GET /api/payments/my-charges...');
    const chargesRes = await axios.get(`${BASE_URL}/payments/my-charges`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      chargesRes.status === 200 &&
        typeof chargesRes.data.data.totalPendingAmount === 'number' &&
        typeof chargesRes.data.data.totalPaidAmount === 'number' &&
        Array.isArray(chargesRes.data.data.pendingCharges) &&
        Array.isArray(chargesRes.data.data.paidCharges),
      'Resident charges breakdown returns pending and paid charge lists'
    );

    // 4. Test Atomic Payment Flow (POST /api/payments/pay)
    console.log('\n4. Testing Atomic Payment Flow (POST /api/payments/pay)...');
    // Ensure we have a pending charge for A-101 to pay
    const testCharge = await prisma.charge.create({
      data: {
        buildingId: flatA101!.buildingId,
        flatId: flatA101!.id,
        type: ChargeType.MAINTENANCE,
        title: 'Phase 8 Test Society Maintenance',
        description: 'Automated test charge for atomic payment verification',
        amount: 2500.0,
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        status: ChargeStatus.PENDING,
      },
    });

    const payRes = await axios.post(
      `${BASE_URL}/payments/pay`,
      {
        chargeId: testCharge.id,
        paymentMethod: 'UPI',
        notes: 'Verified Phase 8 Payment',
      },
      {
        headers: { Authorization: `Bearer ${residentToken}` },
      }
    );

    assert(
      payRes.status === 201 &&
        payRes.data.data.status === 'PAID' &&
        payRes.data.data.amountPaid === 2500 &&
        payRes.data.data.transactionRef.startsWith('TXN-'),
      'Atomic payment processed successfully with simulated transaction reference'
    );

    // Verify in database: Charge status is PAID
    const verifiedCharge = await prisma.charge.findUnique({
      where: { id: testCharge.id },
    });
    assert(
      verifiedCharge?.status === ChargeStatus.PAID,
      'Database Charge status updated to PAID atomically'
    );

    // Verify in database: Payment record exists
    const verifiedPayment = await prisma.payment.findFirst({
      where: { chargeId: testCharge.id },
    });
    assert(
      verifiedPayment !== null && Number(verifiedPayment.amountPaid) === 2500,
      'Payment record created with exact amount and SUCCESS status'
    );

    // Verify Notifications: Resident received receipt notification
    const residentNotif = await prisma.notification.findFirst({
      where: {
        userId: residentUser.id,
        type: NotificationType.PAYMENT_SUCCESS,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      residentNotif !== null && residentNotif.title.includes('2,500'),
      'Resident received in-app payment receipt notification'
    );

    // Verify Notifications: Admin received payment received notification
    const adminNotif = await prisma.notification.findFirst({
      where: {
        userId: adminUser.id,
        type: NotificationType.PAYMENT_SUCCESS,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      adminNotif !== null && adminNotif.title.includes('Unit A-101'),
      'Admin received in-app notification of incoming payment'
    );

    // Verify Audit Log: Action PAYMENT recorded
    const auditEntry = await prisma.auditLog.findFirst({
      where: {
        userId: residentUser.id,
        action: 'PAYMENT',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      auditEntry !== null && auditEntry.resource === 'Payment',
      'Audit log recorded for payment transaction'
    );

    // 5. Test Prevent Double Payment on settled charge
    console.log('\n5. Testing double payment prevention...');
    try {
      await axios.post(
        `${BASE_URL}/payments/pay`,
        { chargeId: testCharge.id, paymentMethod: 'UPI' },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Paying already settled charge should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('already been settled'),
        'Double payment prevented with 400 error: already been settled'
      );
    }

    // 6. Test Cross-Flat Payment Prevention
    console.log('\n6. Testing cross-unit payment authorization protection...');
    const foreignCharge = await prisma.charge.create({
      data: {
        buildingId: flatB101!.buildingId,
        flatId: flatB101!.id,
        type: ChargeType.PARKING,
        title: 'Tower B Clubhouse Booking',
        amount: 1000.0,
        dueDate: new Date(),
        status: ChargeStatus.PENDING,
      },
    });

    try {
      await axios.post(
        `${BASE_URL}/payments/pay`,
        { chargeId: foreignCharge.id, paymentMethod: 'UPI' },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Resident should NOT be able to pay for a foreign flat');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('Access denied'),
        'Cross-unit payment blocked: resident cannot pay for another unit'
      );
    } finally {
      // Clean up foreign test charge
      await prisma.charge.delete({ where: { id: foreignCharge.id } }).catch(() => {});
    }

    // 7. Test POST /api/flats/my-issues (Resident issue reporting)
    console.log('\n7. Testing POST /api/flats/my-issues...');
    const issueRes = await axios.post(
      `${BASE_URL}/flats/my-issues`,
      {
        title: 'Water pressure low in bathroom',
        description: 'The pressure has dropped since yesterday morning.',
        category: 'PLUMBING',
        priority: 'HIGH',
      },
      {
        headers: { Authorization: `Bearer ${residentToken}` },
      }
    );
    assert(
      issueRes.status === 201 &&
        issueRes.data.data.title === 'Water pressure low in bathroom' &&
        issueRes.data.data.category === 'PLUMBING' &&
        issueRes.data.data.status === 'OPEN' &&
        issueRes.data.data.flatId === flatA101!.id,
      'Resident can file new complaint/issue associated with their unit'
    );

    // Verify Issue Audit Log
    const issueAudit = await prisma.auditLog.findFirst({
      where: {
        userId: residentUser.id,
        action: 'REPORT_ISSUE',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      issueAudit !== null && issueAudit.resource === 'Issue',
      'Audit log recorded for reported issue'
    );

    console.log(`\n===============================================`);
    console.log(`🎉 Test Results: ${passed} / ${total} tests passed.`);
    console.log(`===============================================`);
  } catch (err: any) {
    console.error('Unexpected test error:', err.response?.data || err.message);
  } finally {
    await prisma.$disconnect();
  }
}

testResidentSystem();
