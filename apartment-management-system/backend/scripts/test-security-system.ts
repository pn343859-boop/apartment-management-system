import axios from 'axios';
import prisma from '../src/config/prisma';
import { VisitorStatus, DeliveryStatus, NotificationType } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';

async function testSecuritySystem() {
  console.log('🧪 Starting Phase 10 Security & Gatekeeper System Test Suite...\n');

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
    // 0. Setup: Obtain Security & Resident tokens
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
    const residentUser = residentLoginRes.data.data.user;

    const flatA101 = await prisma.flat.findFirst({
      where: { flatNumber: 'A-101' },
      include: { building: true },
    });

    const flatB101 = await prisma.flat.findFirst({
      where: { flatNumber: 'B-101' },
      include: { building: true },
    });

    // Reset today's security attendance for deterministic test
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    await prisma.attendance.deleteMany({
      where: { userId: securityUser.id, date: today },
    });

    // 1. Test GET /api/visitors/overview
    console.log('1. Testing GET /api/visitors/overview...');
    const overviewRes = await axios.get(`${BASE_URL}/visitors/overview`, {
      headers: { Authorization: `Bearer ${securityToken}` },
    });
    assert(
      overviewRes.status === 200 &&
        overviewRes.data.data.officer.badgeNumber === 'SEC-A-01' &&
        overviewRes.data.data.officer.agencyName.includes('BlackShield') &&
        overviewRes.data.data.officer.assignedShift === 'MORNING' &&
        Array.isArray(overviewRes.data.data.flats) &&
        overviewRes.data.data.flats.length >= 4,
      'Security overview returns officer profile, badge, shift, and building flats'
    );

    // 2. Test Security Shift Attendance Punch-In
    console.log('\n2. Testing Security Guard Duty Punch-In...');
    const checkInRes = await axios.post(
      `${BASE_URL}/attendance/check-in`,
      { notes: 'Main gate checkpoint security duty started' },
      { headers: { Authorization: `Bearer ${securityToken}` } }
    );
    assert(
      checkInRes.status === 201 &&
        checkInRes.data.data.status === 'PRESENT' &&
        checkInRes.data.data.checkIn !== null &&
        checkInRes.data.data.shift === 'MORNING',
      'Security officer successfully punched in for duty'
    );

    // Verify Attendance DB & Audit Log
    const secAttendance = await prisma.attendance.findUnique({
      where: { userId_date: { userId: securityUser.id, date: today } },
    });
    assert(
      secAttendance !== null && secAttendance.checkIn !== null,
      'Attendance record created in database for security officer'
    );

    const checkInAudit = await prisma.auditLog.findFirst({
      where: { userId: securityUser.id, action: 'CHECK_IN' },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      checkInAudit !== null && checkInAudit.resource === 'Attendance',
      'Audit log recorded for security CHECK_IN action'
    );

    // 3. Test Visitor Check-In Flow (POST /api/visitors)
    console.log('\n3. Testing Visitor Entry Check-In Flow...');
    const visitorRes = await axios.post(
      `${BASE_URL}/visitors`,
      {
        flatId: flatA101!.id,
        name: 'Amit Sharma',
        phone: '+91 9123456780',
        purpose: 'Weekend Guest Visit',
        vehicleNo: 'KA 01 MJ 5566',
        notes: 'Visitor verified with photo ID at gate',
      },
      {
        headers: { Authorization: `Bearer ${securityToken}` },
      }
    );
    assert(
      visitorRes.status === 201 &&
        visitorRes.data.data.status === 'CHECKED_IN' &&
        visitorRes.data.data.name === 'Amit Sharma' &&
        visitorRes.data.data.flat.flatNumber === 'A-101',
      'Visitor checked in successfully with status CHECKED_IN'
    );

    const createdVisitorId = visitorRes.data.data.id;

    // Verify Visitor DB Record
    const dbVisitor = await prisma.visitor.findUnique({
      where: { id: createdVisitorId },
    });
    assert(
      dbVisitor !== null && dbVisitor.status === VisitorStatus.CHECKED_IN,
      'Visitor record persisted in database with status CHECKED_IN'
    );

    // Verify Resident Notification: Rahul received VISITOR notification
    const residentVisNotif = await prisma.notification.findFirst({
      where: {
        userId: residentUser.id,
        type: NotificationType.VISITOR,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      residentVisNotif !== null && residentVisNotif.title.includes('Amit Sharma'),
      'Resident received in-app alert notification of visitor arrival'
    );

    // Verify Visitor Audit Log
    const visitorAudit = await prisma.auditLog.findFirst({
      where: {
        userId: securityUser.id,
        action: 'VISITOR_CHECK_IN',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      visitorAudit !== null && visitorAudit.resource === 'Visitor',
      'Audit log recorded for VISITOR_CHECK_IN action'
    );

    // 4. Test GET /api/visitors/active
    console.log('\n4. Testing Active Visitors Query...');
    const activeVisRes = await axios.get(`${BASE_URL}/visitors/active`, {
      headers: { Authorization: `Bearer ${securityToken}` },
    });
    assert(
      activeVisRes.status === 200 &&
        Array.isArray(activeVisRes.data.data) &&
        activeVisRes.data.data.some((v: any) => v.id === createdVisitorId),
      'Active visitors list returns visitor currently inside premises'
    );

    // 5. Test Visitor Check-Out Flow (PATCH /api/visitors/:id/exit)
    console.log('\n5. Testing Visitor Departure Exit Flow...');
    const checkOutVisRes = await axios.patch(
      `${BASE_URL}/visitors/${createdVisitorId}/exit`,
      {},
      { headers: { Authorization: `Bearer ${securityToken}` } }
    );
    assert(
      checkOutVisRes.status === 200 &&
        checkOutVisRes.data.data.status === 'CHECKED_OUT' &&
        checkOutVisRes.data.data.exitTime !== null,
      'Visitor departure exit logged successfully'
    );

    // Verify DB update
    const dbExitedVisitor = await prisma.visitor.findUnique({
      where: { id: createdVisitorId },
    });
    assert(
      dbExitedVisitor?.status === VisitorStatus.CHECKED_OUT && dbExitedVisitor.exitTime !== null,
      'Database visitor status updated to CHECKED_OUT with exit timestamp'
    );

    // Verify exit audit log
    const exitAudit = await prisma.auditLog.findFirst({
      where: {
        userId: securityUser.id,
        action: 'VISITOR_CHECK_OUT',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      exitAudit !== null && exitAudit.resource === 'Visitor',
      'Audit log recorded for VISITOR_CHECK_OUT action'
    );

    // Test prevent double check-out
    try {
      await axios.patch(
        `${BASE_URL}/visitors/${createdVisitorId}/exit`,
        {},
        { headers: { Authorization: `Bearer ${securityToken}` } }
      );
      assert(false, 'Double checkout of visitor should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('already checked out'),
        'Double visitor checkout blocked with 400 error'
      );
    }

    // 6. Test Delivery Package Logging Flow (POST /api/deliveries)
    console.log('\n6. Testing Parcel Delivery Logging Flow...');
    const deliveryRes = await axios.post(
      `${BASE_URL}/deliveries`,
      {
        flatId: flatA101!.id,
        company: 'Amazon Prime',
        deliveryPerson: 'Karan Kumar',
        trackingNo: 'AMZ-99442211',
        notes: 'Handed over at security gate',
      },
      {
        headers: { Authorization: `Bearer ${securityToken}` },
      }
    );
    assert(
      deliveryRes.status === 201 &&
        deliveryRes.data.data.status === 'RECEIVED_AT_GATE' &&
        deliveryRes.data.data.company === 'Amazon Prime' &&
        deliveryRes.data.data.flat.flatNumber === 'A-101',
      'Delivery parcel logged at gate with status RECEIVED_AT_GATE'
    );

    const createdDeliveryId = deliveryRes.data.data.id;

    // Verify Delivery DB Record
    const dbDelivery = await prisma.delivery.findUnique({
      where: { id: createdDeliveryId },
    });
    assert(
      dbDelivery !== null && dbDelivery.status === DeliveryStatus.RECEIVED_AT_GATE,
      'Delivery record persisted in database with status RECEIVED_AT_GATE'
    );

    // Verify Resident Notification: Rahul received DELIVERY notification
    const residentDelNotif = await prisma.notification.findFirst({
      where: {
        userId: residentUser.id,
        type: NotificationType.DELIVERY,
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      residentDelNotif !== null && residentDelNotif.title.includes('Amazon Prime'),
      'Resident received in-app alert notification of parcel arrival at gate'
    );

    // Verify Delivery Audit Log
    const deliveryAudit = await prisma.auditLog.findFirst({
      where: {
        userId: securityUser.id,
        action: 'DELIVERY_LOGGED',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      deliveryAudit !== null && deliveryAudit.resource === 'Delivery',
      'Audit log recorded for DELIVERY_LOGGED action'
    );

    // 7. Test Gate Deliveries List (GET /api/deliveries/gate)
    console.log('\n7. Testing Gate Deliveries List Query...');
    const gateDelRes = await axios.get(`${BASE_URL}/deliveries/gate`, {
      headers: { Authorization: `Bearer ${securityToken}` },
    });
    assert(
      gateDelRes.status === 200 &&
        Array.isArray(gateDelRes.data.data) &&
        gateDelRes.data.data.some((d: any) => d.id === createdDeliveryId),
      'Gate deliveries query returns pending parcels held at gate'
    );

    // 8. Test Delivery Handover / Collection Flow (PATCH /api/deliveries/:id/collect)
    console.log('\n8. Testing Parcel Handover to Resident Flow...');
    const collectDelRes = await axios.patch(
      `${BASE_URL}/deliveries/${createdDeliveryId}/collect`,
      {},
      { headers: { Authorization: `Bearer ${securityToken}` } }
    );
    assert(
      collectDelRes.status === 200 &&
        collectDelRes.data.data.status === 'COLLECTED_BY_RESIDENT' &&
        collectDelRes.data.data.collectedAt !== null,
      'Delivery marked collected with status COLLECTED_BY_RESIDENT'
    );

    // Verify DB update
    const dbCollectedDelivery = await prisma.delivery.findUnique({
      where: { id: createdDeliveryId },
    });
    assert(
      dbCollectedDelivery?.status === DeliveryStatus.COLLECTED_BY_RESIDENT &&
        dbCollectedDelivery.collectedAt !== null,
      'Database delivery status updated to COLLECTED_BY_RESIDENT with collectedAt timestamp'
    );

    // Verify collection audit log
    const collectAudit = await prisma.auditLog.findFirst({
      where: {
        userId: securityUser.id,
        action: 'DELIVERY_COLLECTED',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      collectAudit !== null && collectAudit.resource === 'Delivery',
      'Audit log recorded for DELIVERY_COLLECTED action'
    );

    // Test prevent double collection
    try {
      await axios.patch(
        `${BASE_URL}/deliveries/${createdDeliveryId}/collect`,
        {},
        { headers: { Authorization: `Bearer ${securityToken}` } }
      );
      assert(false, 'Double collection of package should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('already been marked as collected'),
        'Double delivery collection blocked with 400 error'
      );
    }

    // 9. Test RBAC & Cross-Building Security Guards
    console.log('\n9. Testing Security RBAC & Cross-Building protection...');
    try {
      await axios.post(
        `${BASE_URL}/visitors`,
        { flatId: flatA101!.id, name: 'Hacker', purpose: 'Breach' },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Resident should not log visitor entry');
    } catch (err: any) {
      assert(
        err.response?.status === 403 &&
          err.response?.data?.message?.includes('Forbidden'),
        'Resident visitor check-in attempt blocked with 403 Forbidden'
      );
    }

    try {
      await axios.post(
        `${BASE_URL}/visitors`,
        { flatId: flatB101!.id, name: 'Cross Building Visitor', purpose: 'Visit' },
        { headers: { Authorization: `Bearer ${securityToken}` } }
      );
      assert(false, 'Security should not log visitor for another building flat');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('does not exist in this building'),
        'Cross-building visitor check-in blocked: flat does not exist in officer building'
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

testSecuritySystem();
