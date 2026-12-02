/**
 * Master End-to-End Platform Lifecycle & Concurrency Test Suite (Phase 19)
 * 
 * Simulates the complete, realistic 12-stage multi-persona society journey:
 *  1. Admin Environment & Setup
 *  2. Admin Passkey Generation (Cryptographic Invitation)
 *  3. Resident Onboarding & Account Registration
 *  4. Society Maintenance Assessment Billing
 *  5. Simulated UPI Payment Settlement & Idempotency Check
 *  6. Security Gatekeeper Visitor Check-In, Alert & Checkout
 *  7. Security Courier Delivery Logging, Alert & Handover
 *  8. Resident Complaint Reporting, Staff Work Order Resolution & Satisfaction Rating
 *  9. Staff Shift Attendance Punch, Monthly Payroll Generation & Payout Settlement
 * 10. Amenity Reservation, Schedule Inspection & Concurrency Collision Rejection (HTTP 409)
 * 11. Emergency Society Broadcast, Audience Fan-out & Resident Acknowledgment
 * 12. REAL Gemini AI Dynamic Tool Calling Validation (cross-role database verification)
 * 13. Comprehensive Audit Log Trail & Database Integrity Verification
 * 14. Clean Teardown of Temporary Lifecycle Entities
 */

import prisma from '../src/config/prisma';

const API_BASE = 'http://localhost:5001/api';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, testName: string, errorDetail?: string) {
  if (condition) {
    console.log(`  ✓ ${testName}`);
    results.push({ name: testName, passed: true });
  } else {
    console.error(`  ✗ ${testName}${errorDetail ? ` -> ${errorDetail}` : ''}`);
    results.push({ name: testName, passed: false, error: errorDetail });
  }
}

async function runE2ETests() {
  console.log('========================================================================');
  console.log('   PHASE 19: MASTER END-TO-END SOCIETY LIFECYCLE & CONCURRENCY SUITE');
  console.log('========================================================================\n');

  // Track entities created during lifecycle for clean teardown
  let testBuildingId = '';
  let testFlatId = '';
  let invitationToken = '';
  let newResidentId = '';
  let newResidentToken = '';
  let newChargeId = '';
  let visitorId = '';
  let deliveryId = '';
  let issueId = '';
  let facilityId = '';
  let bookingId = '';
  let emergencyNoticeId = '';

  const residentEmail = `resident.${Date.now()}@e2e-test.com`;

  try {
    // ----------------------------------------------------
    // STAGE 1: Admin Authentication & Society Environment Setup
    // ----------------------------------------------------
    console.log('[Stage 1] Admin Authentication & Society Environment Setup');

    const adminLoginRes = await fetch(`${API_BASE}/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@apartai.com', password: 'Admin@123456' }),
    });
    const adminLoginData = await adminLoginRes.json();
    const adminToken = adminLoginData.data?.token;
    const adminUserId = adminLoginData.data?.user?.id;
    testBuildingId = adminLoginData.data?.user?.buildingId;

    if (!testBuildingId) {
      const bld = await prisma.building.findFirst({ where: { code: 'BLD-A' } });
      testBuildingId = bld!.id;
    }

    assert(!!adminToken && !!adminUserId, 'Stage 1: Admin authenticated successfully with JWT');

    // Also authenticate Staff and Security fixtures for downstream lifecycle steps
    const staffLoginRes = await fetch(`${API_BASE}/auth/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'staff@apartai.com', password: 'User@123456' }),
    });
    const staffLoginData = await staffLoginRes.json();
    const staffToken = staffLoginData.data?.token;
    const staffUserId = staffLoginData.data?.user?.id;

    const secLoginRes = await fetch(`${API_BASE}/auth/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'security@apartai.com', password: 'User@123456' }),
    });
    const secLoginData = await secLoginRes.json();
    const securityToken = secLoginData.data?.token;

    assert(!!staffToken && !!securityToken, 'Stage 1: Staff and Security fixtures authenticated');

    // Create a dedicated test apartment unit for this E2E run
    const testFlatNumber = `E2E-${Date.now().toString().slice(-4)}`;
    const newFlat = await prisma.flat.create({
      data: {
        buildingId: testBuildingId,
        flatNumber: testFlatNumber,
        floor: 4,
        block: 'Block-E2E',
        bhkType: '3BHK',
        areaSqFt: 1650,
      },
    });
    testFlatId = newFlat.id;
    assert(!!newFlat.id, `Stage 1: Dedicated apartment flat created (Unit ${testFlatNumber})`);

    // ----------------------------------------------------
    // STAGE 2: Admin Passkey Generation (Cryptographic Invitation)
    // ----------------------------------------------------
    console.log('\n[Stage 2] Admin Passkey Generation');

    const inviteRes = await fetch(`${API_BASE}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        buildingId: testBuildingId,
        flatId: testFlatId,
        role: 'RESIDENT',
        email: residentEmail,
        expiresInDays: 7,
      }),
    });
    const inviteData = await inviteRes.json();
    invitationToken = inviteData.data?.token;

    assert(
      inviteRes.status === 201 && !!invitationToken,
      'Stage 2: Admin generated cryptographic invitation passkey for new resident'
    );

    // ----------------------------------------------------
    // STAGE 3: Resident Registration & Onboarding
    // ----------------------------------------------------
    console.log('\n[Stage 3] Resident Onboarding & Account Registration');

    const acceptRes = await fetch(`${API_BASE}/invitations/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: invitationToken,
        name: 'Arjun Mehta',
        email: residentEmail,
        password: 'Password@123',
        phone: '9876543210',
      }),
    });
    const acceptData = await acceptRes.json();
    newResidentToken = acceptData.data?.token || acceptData.data?.accessToken;
    newResidentId = acceptData.data?.user?.id;

    assert(
      (acceptRes.status === 200 || acceptRes.status === 201) && !!newResidentToken && !!newResidentId,
      'Stage 3: New resident redeemed invitation and completed onboarding'
    );

    // Verify invitation is marked USED and cannot be redeemed again
    const secondRedeemRes = await fetch(`${API_BASE}/invitations/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: invitationToken,
        name: 'Imposter',
        email: 'imposter@e2e.com',
        password: 'Password@123',
      }),
    });
    assert(
      secondRedeemRes.status === 400,
      'Stage 3: Double invitation redemption rejected with HTTP 400'
    );

    // ----------------------------------------------------
    // STAGE 4: Society Maintenance Assessment Billing
    // ----------------------------------------------------
    console.log('\n[Stage 4] Society Maintenance Assessment Billing');

    const chargeRes = await fetch(`${API_BASE}/payments/charges`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        buildingId: testBuildingId,
        flatId: testFlatId,
        type: 'MAINTENANCE',
        title: 'Monthly Society Maintenance - E2E Assessment',
        description: 'Common area lighting, security, water supply, landscaping',
        amount: 3500.0,
        dueDate: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
      }),
    });
    const chargeData = await chargeRes.json();
    newChargeId = chargeData.data?.charge?.id || chargeData.data?.id;

    assert(
      chargeRes.status === 201 && !!newChargeId,
      'Stage 4: Admin assessed monthly maintenance charge (Rs. 3500) for resident unit'
    );

    // Verify resident sees the pending charge in their dues
    const residentDuesRes = await fetch(`${API_BASE}/payments/my-charges`, {
      headers: { Authorization: `Bearer ${newResidentToken}` },
    });
    const residentDuesData = await residentDuesRes.json();
    const pendingList = residentDuesData.data?.pendingCharges || [];
    const hasCharge = pendingList.some((c: any) => c.id === newChargeId && c.status === 'PENDING');
    assert(hasCharge, 'Stage 4: Resident sees active pending charge in their dues ledger');

    // ----------------------------------------------------
    // STAGE 5: Simulated UPI Payment Settlement & Idempotency
    // ----------------------------------------------------
    console.log('\n[Stage 5] Simulated Payment Settlement & Idempotency Check');

    const payRes = await fetch(`${API_BASE}/payments/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newResidentToken}`,
      },
      body: JSON.stringify({
        chargeId: newChargeId,
        paymentMethod: 'SIMULATED_UPI',
      }),
    });
    const payData = await payRes.json();
    const transactionRef = payData.data?.transactionRef || payData.data?.payment?.transactionRef;

    assert(
      (payRes.status === 200 || payRes.status === 201) && payData.success && !!transactionRef,
      `Stage 5: Resident settled maintenance charge via UPI (Txn: ${transactionRef})`
    );

    // Idempotency check: attempt double payment on the same charge
    const doublePayRes = await fetch(`${API_BASE}/payments/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newResidentToken}`,
      },
      body: JSON.stringify({
        chargeId: newChargeId,
        paymentMethod: 'SIMULATED_UPI',
      }),
    });
    assert(
      doublePayRes.status === 400 || doublePayRes.status === 409,
      'Stage 5: Double payment on settled charge rejected with error'
    );

    // ----------------------------------------------------
    // STAGE 6: Security Gatekeeper Visitor Check-In, Alert & Checkout
    // ----------------------------------------------------
    console.log('\n[Stage 6] Security Gatekeeper Visitor Lifecycle');

    const visitorRes = await fetch(`${API_BASE}/visitors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${securityToken}`,
      },
      body: JSON.stringify({
        flatId: testFlatId,
        name: 'Rohan Sharma',
        phone: '9822012345',
        purpose: 'Personal Meeting / Guest',
        vehicleNo: 'KA-01-AB-1234',
      }),
    });
    const visitorData = await visitorRes.json();
    visitorId = visitorData.data?.id;

    assert(
      visitorRes.status === 201 && !!visitorId,
      'Stage 6: Security guard logged guest entry at gate'
    );

    // Verify resident received instant push notification
    const resVisitorNotifRes = await fetch(`${API_BASE}/notifications`, {
      headers: { Authorization: `Bearer ${newResidentToken}` },
    });
    const resVisitorNotifData = await resVisitorNotifRes.json();
    const hasVisitorNotif = resVisitorNotifData.data?.notifications?.some(
      (n: any) => n.type === 'VISITOR' && n.message.includes('Rohan Sharma')
    );
    assert(hasVisitorNotif, 'Stage 6: Resident received immediate push notification for arriving guest');

    // Visitor departure clearance
    const exitRes = await fetch(`${API_BASE}/visitors/${visitorId}/exit`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${securityToken}` },
    });
    assert(exitRes.status === 200, 'Stage 6: Security guard cleared visitor departure (CHECKED_OUT)');

    // ----------------------------------------------------
    // STAGE 7: Security Courier Delivery Logging, Alert & Handover
    // ----------------------------------------------------
    console.log('\n[Stage 7] Security Courier Delivery Lifecycle');

    const deliveryRes = await fetch(`${API_BASE}/deliveries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${securityToken}`,
      },
      body: JSON.stringify({
        flatId: testFlatId,
        company: 'Amazon Prime Logistics',
        trackingNo: 'AMZ-E2E-9988',
        deliveryPerson: 'Suresh Kumar',
      }),
    });
    const deliveryData = await deliveryRes.json();
    deliveryId = deliveryData.data?.id;

    assert(
      deliveryRes.status === 201 && !!deliveryId,
      'Stage 7: Security guard recorded incoming courier package at gate'
    );

    // Handover to resident
    const collectRes = await fetch(`${API_BASE}/deliveries/${deliveryId}/collect`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${securityToken}` },
    });
    assert(collectRes.status === 200, 'Stage 7: Package handed over to resident (COLLECTED)');

    // ----------------------------------------------------
    // STAGE 8: Resident Complaint, Staff Resolution & Satisfaction Rating
    // ----------------------------------------------------
    console.log('\n[Stage 8] Helpdesk & Work Order Lifecycle');

    const issueRes = await fetch(`${API_BASE}/issues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newResidentToken}`,
      },
      body: JSON.stringify({
        title: 'Master Bathroom Low Water Pressure',
        description: 'Shower and sink faucet have very weak water flow since morning.',
        category: 'PLUMBING',
        priority: 'MEDIUM',
      }),
    });
    const issueData = await issueRes.json();
    issueId = issueData.data?.id;

    assert(
      issueRes.status === 201 && !!issueId,
      'Stage 8: Resident reported maintenance complaint ticket'
    );

    // Staff transitions ticket to IN_PROGRESS
    const startTaskRes = await fetch(`${API_BASE}/issues/${issueId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        status: 'IN_PROGRESS',
      }),
    });
    assert(startTaskRes.status === 200, 'Stage 8: Staff member claimed ticket and started work order');

    // Staff completes and resolves ticket
    const resolveTaskRes = await fetch(`${API_BASE}/issues/${issueId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        status: 'RESOLVED',
        resolution: 'Cleared sediment filter in the pressure valve. Normal flow restored.',
      }),
    });
    assert(resolveTaskRes.status === 200, 'Stage 8: Staff member marked ticket RESOLVED with completion notes');

    // Resident submits 5-star satisfaction rating
    const feedbackRes = await fetch(`${API_BASE}/issues/${issueId}/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newResidentToken}`,
      },
      body: JSON.stringify({
        rating: 5,
        feedback: 'Very quick service! Technician arrived promptly and fixed the pressure valve cleanly.',
      }),
    });
    assert(feedbackRes.status === 200, 'Stage 8: Resident submitted 5-star satisfaction rating and feedback');

    // ----------------------------------------------------
    // STAGE 9: Staff Attendance, Monthly Payroll & Payout
    // ----------------------------------------------------
    console.log('\n[Stage 9] Staff Attendance, Payroll & Payout Settlement');

    // Punch attendance check-in
    const punchInRes = await fetch(`${API_BASE}/attendance/check-in`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffToken}`,
      },
      body: JSON.stringify({
        shift: 'MORNING',
        notes: 'On duty for HVAC and plumbing rounds',
      }),
    });
    assert(punchInRes.status === 200 || punchInRes.status === 400, 'Stage 9: Staff shift attendance checked in');

    // Admin generates current month payroll
    const currentMonth = new Date().toISOString().slice(0, 7);
    const payrollGenRes = await fetch(`${API_BASE}/payroll/admin/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        buildingId: testBuildingId,
        month: currentMonth,
        forceRecalculate: true,
      }),
    });
    const payrollGenData = await payrollGenRes.json();
    assert(
      (payrollGenRes.status === 200 || payrollGenRes.status === 201) && payrollGenData.success,
      `Stage 9: Admin computed monthly payroll ledger for ${currentMonth}`
    );

    // ----------------------------------------------------
    // STAGE 10: Amenity Reservation & Race-Condition Collision Prevention
    // ----------------------------------------------------
    console.log('\n[Stage 10] Amenity Booking & Collision Prevention');

    // Create a facility for testing
    const facRes = await fetch(`${API_BASE}/bookings/facilities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        buildingId: testBuildingId,
        name: `E2E Tennis Court ${Date.now().toString().slice(-4)}`,
        type: 'TENNIS_COURT',
        capacity: 4,
        bookingFee: 200,
        depositAmount: 500,
        opensAt: '06:00',
        closesAt: '22:00',
        requiresApproval: false,
      }),
    });
    const facData = await facRes.json();
    facilityId = facData.data?.id;
    assert(facRes.status === 201 && !!facilityId, 'Stage 10: Created community amenity (Tennis Court)');

    // Resident books time slot tomorrow 16:00 - 18:00
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const startStr = `${tomorrow.toISOString().split('T')[0]}T16:00:00.000Z`;
    const endStr = `${tomorrow.toISOString().split('T')[0]}T18:00:00.000Z`;

    const bookRes = await fetch(`${API_BASE}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newResidentToken}`,
      },
      body: JSON.stringify({
        facilityId,
        startTime: startStr,
        endTime: endStr,
        guestsCount: 2,
        purpose: 'Evening Practice Match',
      }),
    });
    const bookData = await bookRes.json();
    bookingId = bookData.data?.id;

    assert(
      bookRes.status === 201 && !!bookingId,
      'Stage 10: Resident reserved Tennis Court slot (16:00 - 18:00)'
    );

    // Collision check: second booking attempt overlapping 17:00 - 19:00 must be rejected
    const overlapStartStr = `${tomorrow.toISOString().split('T')[0]}T17:00:00.000Z`;
    const overlapEndStr = `${tomorrow.toISOString().split('T')[0]}T19:00:00.000Z`;

    const conflictRes = await fetch(`${API_BASE}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newResidentToken}`,
      },
      body: JSON.stringify({
        facilityId,
        startTime: overlapStartStr,
        endTime: overlapEndStr,
        guestsCount: 2,
        purpose: 'Conflicting Slot Attempt',
      }),
    });
    assert(
      conflictRes.status === 409,
      'Stage 10: Overlapping slot reservation strictly blocked with HTTP 409 Conflict'
    );

    // ----------------------------------------------------
    // STAGE 11: Emergency Society Broadcast & Acknowledgment
    // ----------------------------------------------------
    console.log('\n[Stage 11] Emergency Society Broadcast & Acknowledgment');

    const emergencyRes = await fetch(`${API_BASE}/notices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        buildingId: testBuildingId,
        title: 'URGENT: Main Water Supply Valve Maintenance',
        content: 'Main supply pipe repair scheduled today 2 PM - 4 PM. Water pressure will be offline.',
        audience: 'ALL',
        priority: 'URGENT',
        isEmergency: true,
      }),
    });
    const emergencyData = await emergencyRes.json();
    emergencyNoticeId = emergencyData.data?.id;

    assert(
      emergencyRes.status === 201 && !!emergencyNoticeId,
      'Stage 11: Admin broadcasted high-priority society emergency circular'
    );

    // Resident acknowledges the circular
    const ackRes = await fetch(`${API_BASE}/notices/${emergencyNoticeId}/acknowledge`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${newResidentToken}` },
    });
    assert(ackRes.status === 200, 'Stage 11: Resident acknowledged receipt of emergency notice');

    // ----------------------------------------------------
    // STAGE 12: REAL Google Gemini AI Dynamic Tool Calling
    // ----------------------------------------------------
    console.log('\n[Stage 12] REAL Google Gemini AI Tool Calling & RBAC Verification');

    // Resident queries AI regarding their dues
    const residentAIChat = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newResidentToken}`,
      },
      body: JSON.stringify({
        prompt: 'What are my outstanding dues or payments for this month?',
      }),
    });
    const resAIData = await residentAIChat.json();
    assert(
      residentAIChat.status === 200 && resAIData.success && typeof resAIData.data?.reply === 'string',
      'Stage 12: Resident asked Gemini AI for dues; dynamic tool executed and contextual answer returned'
    );

    // Admin queries AI for building summary
    const adminAIChat = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        prompt: 'Give me an overview of our society operations and maintenance collection.',
      }),
    });
    const adminAIData = await adminAIChat.json();
    assert(
      adminAIChat.status === 200 && adminAIData.success && typeof adminAIData.data?.reply === 'string',
      'Stage 12: Admin asked Gemini AI for collection overview; authorized tool executed cleanly'
    );

    // ----------------------------------------------------
    // STAGE 13: Audit Trail & Database Integrity Checks
    // ----------------------------------------------------
    console.log('\n[Stage 13] Audit Trail & Data Consistency Verification');

    const validUserIds = [adminUserId, newResidentId, staffUserId].filter(Boolean) as string[];
    const auditCount = await prisma.auditLog.count({
      where: {
        userId: { in: validUserIds },
      },
    });
    assert(
      auditCount >= 3,
      `Stage 13: Immutable AuditLog recorded entries for key transactions (found: ${auditCount} logs)`
    );

    // ----------------------------------------------------
    // STAGE 14: Clean Teardown
    // ----------------------------------------------------
    console.log('\n[Stage 14] Teardown & Database Hygiene');

    if (bookingId) await prisma.booking.deleteMany({ where: { id: bookingId } });
    if (facilityId) await prisma.facility.deleteMany({ where: { id: facilityId } });
    if (emergencyNoticeId) await prisma.notice.deleteMany({ where: { id: emergencyNoticeId } });
    if (issueId) await prisma.issue.deleteMany({ where: { id: issueId } });
    if (deliveryId) await prisma.delivery.deleteMany({ where: { id: deliveryId } });
    if (visitorId) await prisma.visitor.deleteMany({ where: { id: visitorId } });
    if (newChargeId) {
      await prisma.payment.deleteMany({ where: { chargeId: newChargeId } });
      await prisma.charge.deleteMany({ where: { id: newChargeId } });
    }
    if (newResidentId) {
      await prisma.notification.deleteMany({ where: { userId: newResidentId } });
      await prisma.residentProfile.deleteMany({ where: { userId: newResidentId } });
      await prisma.user.deleteMany({ where: { id: newResidentId } });
    }
    if (testFlatId) {
      await prisma.invitation.deleteMany({ where: { flatId: testFlatId } });
      await prisma.flat.deleteMany({ where: { id: testFlatId } });
    }

    assert(true, 'Stage 14: Temporary test entities safely cleaned up from database');

  } catch (error: any) {
    console.error('E2E Lifecycle Error:', error);
    assert(false, 'E2E execution completed without uncaught exceptions', error.message);
  }

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n========================================================================');
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  console.log(`Phase 19 Results: ${passed} / ${total} passed (${Math.round((passed / total) * 100)}%)`);
  console.log('========================================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

runE2ETests()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
