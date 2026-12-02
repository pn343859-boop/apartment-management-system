/**
 * Phase 16: Facility & Amenity Booking System Test Suite
 * End-to-end integration test validating:
 * 1. Admin facility catalog management (Party Hall with approval, Tennis Court auto-confirm)
 * 2. Resident facility discovery & listing
 * 3. Booking creation with capacity validation & advance days enforcement
 * 4. Slot collision avoidance (HTTP 409 Conflict on overlapping bookings)
 * 5. Admin booking request approval workflow & in-app notifications
 * 6. Auto-confirmation for amenities with requiresApproval: false
 * 7. Admin booking request rejection workflow with custom reason
 * 8. Resident booking cancellation workflow & immediate slot freeing
 * 9. Re-booking freed slot verification
 * 10. Admin bookings ledger & KPI analytics (revenue, pending, confirmed counts)
 * 11. Security gatekeeper today's confirmed events retrieval
 * 12. Slot availability calendar query
 * 13. Comprehensive RBAC enforcement & audit logging
 */

import axios from 'axios';
import { PrismaClient, FacilityType, BookingStatus, Role } from '@prisma/client';

const API_BASE = 'http://localhost:5001/api';
const prisma = new PrismaClient();

let adminToken = '';
let residentToken = '';
let staffToken = '';
let securityToken = '';

let testBuildingId = '';
let adminUserId = '';
let residentUserId = '';
let staffUserId = '';
let securityUserId = '';

let partyHallId = '';
let tennisCourtId = '';
let testBookingId = '';
let tennisBookingId = '';
let rejectedBookingId = '';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] Test ${totalTests}: ${message}`);
  } else {
    console.error(`  [FAIL] Test ${totalTests}: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function run() {
  console.log('========================================================================');
  console.log('   PHASE 16: FACILITY & AMENITY BOOKING SYSTEM TEST SUITE');
  console.log('========================================================================\n');

  // STEP 0: Authentication
  console.log('[Step 0] Authenticating test personas...');
  const [adminAuth, residentAuth, staffAuth, securityAuth] = await Promise.all([
    axios.post(`${API_BASE}/auth/admin/login`, { email: 'admin@apartai.com', password: 'Admin@123456' }),
    axios.post(`${API_BASE}/auth/user/login`, { email: 'resident@apartai.com', password: 'User@123456' }),
    axios.post(`${API_BASE}/auth/user/login`, { email: 'staff@apartai.com', password: 'User@123456' }),
    axios.post(`${API_BASE}/auth/user/login`, { email: 'security@apartai.com', password: 'User@123456' }),
  ]);

  adminToken = adminAuth.data.data.token;
  residentToken = residentAuth.data.data.token;
  staffToken = staffAuth.data.data.token;
  securityToken = securityAuth.data.data.token;

  adminUserId = adminAuth.data.data.user.id;
  residentUserId = residentAuth.data.data.user.id;
  staffUserId = staffAuth.data.data.user.id;
  securityUserId = securityAuth.data.data.user.id;

  testBuildingId = adminAuth.data.data.user.buildingId || residentAuth.data.data.user.buildingId;
  assert(!!testBuildingId, 'Retrieved valid Building ID for test execution');

  // STEP 1: Admin creates Party Hall facility (requiresApproval = true)
  console.log('\n[Step 1] Admin creates Banquet & Party Hall facility...');
  const createPartyHallRes = await axios.post(
    `${API_BASE}/bookings/facilities`,
    {
      buildingId: testBuildingId,
      name: 'Grand Royal Banquet & Party Hall',
      type: 'PARTY_HALL',
      description: 'Air-conditioned banquet hall with dining area, stage, and sound system for resident celebrations.',
      capacity: 60,
      bookingFee: 2500,
      depositAmount: 5000,
      opensAt: '10:00',
      closesAt: '23:00',
      slotDurationMinutes: 240,
      maxAdvanceDays: 30,
      requiresApproval: true,
      rules: 'No loud music after 10 PM. Residents are responsible for post-event cleaning.',
    },
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );

  assert(createPartyHallRes.status === 201, 'Admin created Party Hall facility (HTTP 201)');
  partyHallId = createPartyHallRes.data.data.id;
  assert(createPartyHallRes.data.data.requiresApproval === true, 'Party Hall requires admin approval');
  assert(createPartyHallRes.data.data.capacity === 60, 'Party Hall capacity correctly set to 60');

  // STEP 2: Admin creates Tennis Court facility (requiresApproval = false, auto-confirm)
  console.log('\n[Step 2] Admin creates Tennis Court facility (Auto-Confirm)...');
  const createTennisCourtRes = await axios.post(
    `${API_BASE}/bookings/facilities`,
    {
      buildingId: testBuildingId,
      name: 'Championship Tennis Court 1',
      type: 'TENNIS_COURT',
      description: 'Synthetic floodlit tennis court. Proper non-marking sports shoes mandatory.',
      capacity: 4,
      bookingFee: 200,
      depositAmount: 0,
      opensAt: '06:00',
      closesAt: '22:00',
      slotDurationMinutes: 60,
      maxAdvanceDays: 14,
      requiresApproval: false,
      rules: 'Non-marking shoes only. Maximum 1 hour continuous slot per flat.',
    },
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );

  assert(createTennisCourtRes.status === 201, 'Admin created Tennis Court facility (HTTP 201)');
  tennisCourtId = createTennisCourtRes.data.data.id;
  assert(createTennisCourtRes.data.data.requiresApproval === false, 'Tennis Court is set to auto-confirm');

  // STEP 3: Resident queries available facilities
  console.log('\n[Step 3] Resident lists available community facilities...');
  const facilitiesRes = await axios.get(`${API_BASE}/bookings/facilities?buildingId=${testBuildingId}`, {
    headers: { Authorization: `Bearer ${residentToken}` },
  });

  assert(facilitiesRes.status === 200, 'Resident listed facilities (HTTP 200)');
  const foundHall = facilitiesRes.data.data.find((f: any) => f.id === partyHallId);
  const foundCourt = facilitiesRes.data.data.find((f: any) => f.id === tennisCourtId);
  assert(!!foundHall && !!foundCourt, 'Both Party Hall and Tennis Court discovered by resident');

  // STEP 4: Resident books Party Hall (future date)
  console.log('\n[Step 4] Resident books Party Hall (pending approval)...');
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + 3);
  const startTime = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 14, 0, 0);
  const endTime = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 18, 0, 0);

  const bookHallRes = await axios.post(
    `${API_BASE}/bookings`,
    {
      facilityId: partyHallId,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      guestsCount: 40,
      purpose: 'Family Birthday Anniversary Celebration',
      specialRequests: 'Need 50 chairs and stage lighting enabled',
    },
    { headers: { Authorization: `Bearer ${residentToken}` } }
  );

  assert(bookHallRes.status === 201, 'Resident created Party Hall booking (HTTP 201)');
  testBookingId = bookHallRes.data.data.id;
  assert(bookHallRes.data.data.status === 'PENDING_APPROVAL', 'Initial status is PENDING_APPROVAL as required');
  assert(bookHallRes.data.data.totalFee > 0, 'Total fee calculated correctly');

  // STEP 5: Verify Admin received in-app BOOKING_REQUEST notification
  console.log('\n[Step 5] Checking admin notification fan-out for booking request...');
  const adminNotif = await prisma.notification.findFirst({
    where: {
      userId: adminUserId,
      type: 'BOOKING_REQUEST',
    },
    orderBy: { createdAt: 'desc' },
  });
  assert(!!adminNotif, 'Admin received in-app BOOKING_REQUEST notification');

  // STEP 6: Collision Detection: Attempt overlapping booking on Party Hall
  console.log('\n[Step 6] Testing Slot Collision Avoidance...');
  // Overlapping slot: 16:00 to 20:00 (overlaps with 14:00 - 18:00)
  const overlapStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 16, 0, 0);
  const overlapEnd = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 20, 0, 0);

  let collisionBlocked = false;
  try {
    await axios.post(
      `${API_BASE}/bookings`,
      {
        facilityId: partyHallId,
        startTime: overlapStart.toISOString(),
        endTime: overlapEnd.toISOString(),
        guestsCount: 20,
        purpose: 'Overlapping Evening Reception',
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );
  } catch (err: any) {
    if (err.response?.status === 409) {
      collisionBlocked = true;
    }
  }
  assert(collisionBlocked, 'Overlapping booking blocked with HTTP 409 Conflict');

  // STEP 7: Capacity Validation
  console.log('\n[Step 7] Testing Capacity limit validation...');
  let capacityBlocked = false;
  try {
    const farDate = new Date();
    farDate.setDate(farDate.getDate() + 5);
    await axios.post(
      `${API_BASE}/bookings`,
      {
        facilityId: partyHallId,
        startTime: new Date(farDate.getFullYear(), farDate.getMonth(), farDate.getDate(), 10, 0, 0).toISOString(),
        endTime: new Date(farDate.getFullYear(), farDate.getMonth(), farDate.getDate(), 14, 0, 0).toISOString(),
        guestsCount: 85, // Exceeds capacity 60
        purpose: 'Oversized Gathering',
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );
  } catch (err: any) {
    if (err.response?.status === 400) {
      capacityBlocked = true;
    }
  }
  assert(capacityBlocked, 'Booking exceeding facility capacity blocked with HTTP 400');

  // STEP 8: Advance Booking Window Validation
  console.log('\n[Step 8] Testing Advance Booking Window limit...');
  let advanceBlocked = false;
  try {
    const tooFarDate = new Date();
    tooFarDate.setDate(tooFarDate.getDate() + 45); // Exceeds maxAdvanceDays 30
    await axios.post(
      `${API_BASE}/bookings`,
      {
        facilityId: partyHallId,
        startTime: new Date(tooFarDate.getFullYear(), tooFarDate.getMonth(), tooFarDate.getDate(), 10, 0, 0).toISOString(),
        endTime: new Date(tooFarDate.getFullYear(), tooFarDate.getMonth(), tooFarDate.getDate(), 14, 0, 0).toISOString(),
        guestsCount: 20,
        purpose: 'Too Far Advance Gathering',
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );
  } catch (err: any) {
    if (err.response?.status === 400) {
      advanceBlocked = true;
    }
  }
  assert(advanceBlocked, 'Booking beyond maxAdvanceDays blocked with HTTP 400');

  // STEP 9: Admin approves Party Hall booking
  console.log('\n[Step 9] Admin reviews and approves Party Hall booking...');
  const approveRes = await axios.patch(
    `${API_BASE}/bookings/${testBookingId}/review`,
    { action: 'APPROVE' },
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );

  assert(approveRes.status === 200, 'Admin approved booking (HTTP 200)');
  assert(approveRes.data.data.status === 'CONFIRMED', 'Booking transitioned to CONFIRMED');
  assert(!!approveRes.data.data.approvedAt, 'Approval timestamp recorded');

  // STEP 10: Resident received in-app BOOKING_CONFIRMED notification
  console.log('\n[Step 10] Checking resident notification for booking approval...');
  const residentNotif = await prisma.notification.findFirst({
    where: {
      userId: residentUserId,
      type: 'BOOKING_CONFIRMED',
    },
    orderBy: { createdAt: 'desc' },
  });
  assert(!!residentNotif, 'Resident received in-app BOOKING_CONFIRMED notification');

  // STEP 11: Audit log verification
  console.log('\n[Step 11] Checking immutable audit logging...');
  const auditLogs = await prisma.auditLog.findMany({
    where: {
      action: { in: ['CREATE_FACILITY', 'CREATE_BOOKING', 'APPROVE_BOOKING'] },
    },
  });
  assert(auditLogs.length >= 3, 'Audit logs recorded for facility creation, booking creation, and approval');

  // STEP 12: Resident books Tennis Court (Instant Confirmation)
  console.log('\n[Step 12] Resident books Tennis Court (Instant Confirmation)...');
  const tennisDate = new Date();
  tennisDate.setDate(tennisDate.getDate() + 2);
  const tennisStart = new Date(tennisDate.getFullYear(), tennisDate.getMonth(), tennisDate.getDate(), 8, 0, 0);
  const tennisEnd = new Date(tennisDate.getFullYear(), tennisDate.getMonth(), tennisDate.getDate(), 9, 0, 0);

  const bookTennisRes = await axios.post(
    `${API_BASE}/bookings`,
    {
      facilityId: tennisCourtId,
      startTime: tennisStart.toISOString(),
      endTime: tennisEnd.toISOString(),
      guestsCount: 2,
      purpose: 'Morning Singles Tennis Match',
    },
    { headers: { Authorization: `Bearer ${residentToken}` } }
  );

  assert(bookTennisRes.status === 201, 'Resident booked Tennis Court (HTTP 201)');
  tennisBookingId = bookTennisRes.data.data.id;
  assert(bookTennisRes.data.data.status === 'CONFIRMED', 'Tennis Court booking is immediately CONFIRMED');

  // STEP 13: Instant Collision Check on Confirmed Tennis Court booking
  console.log('\n[Step 13] Checking collision avoidance against confirmed booking...');
  let tennisCollisionBlocked = false;
  try {
    await axios.post(
      `${API_BASE}/bookings`,
      {
        facilityId: tennisCourtId,
        startTime: tennisStart.toISOString(),
        endTime: tennisEnd.toISOString(),
        guestsCount: 4,
        purpose: 'Colliding Doubles Match',
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );
  } catch (err: any) {
    if (err.response?.status === 409) {
      tennisCollisionBlocked = true;
    }
  }
  assert(tennisCollisionBlocked, 'Collision with confirmed Tennis Court booking blocked with HTTP 409');

  // STEP 14: Admin Rejection Workflow
  console.log('\n[Step 14] Testing Admin Rejection Workflow...');
  const rejectDate = new Date();
  rejectDate.setDate(rejectDate.getDate() + 6);
  const rejectStart = new Date(rejectDate.getFullYear(), rejectDate.getMonth(), rejectDate.getDate(), 14, 0, 0);
  const rejectEnd = new Date(rejectDate.getFullYear(), rejectDate.getMonth(), rejectDate.getDate(), 18, 0, 0);

  const tempBooking = await axios.post(
    `${API_BASE}/bookings`,
    {
      facilityId: partyHallId,
      startTime: rejectStart.toISOString(),
      endTime: rejectEnd.toISOString(),
      guestsCount: 30,
      purpose: 'Party to be rejected',
    },
    { headers: { Authorization: `Bearer ${residentToken}` } }
  );
  rejectedBookingId = tempBooking.data.data.id;

  const rejectRes = await axios.patch(
    `${API_BASE}/bookings/${rejectedBookingId}/review`,
    {
      action: 'REJECT',
      rejectionReason: 'Annual electrical maintenance scheduled in the banquet wing',
    },
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );

  assert(rejectRes.status === 200, 'Admin rejected booking request (HTTP 200)');
  assert(rejectRes.data.data.status === 'REJECTED', 'Status changed to REJECTED');
  assert(rejectRes.data.data.rejectionReason.includes('Annual electrical maintenance'), 'Rejection reason persisted');

  // STEP 15: Resident Cancellation Workflow
  console.log('\n[Step 15] Resident cancels Tennis Court booking...');
  const cancelRes = await axios.patch(
    `${API_BASE}/bookings/${tennisBookingId}/cancel`,
    { cancellationReason: 'Weather forecast predicts heavy rain' },
    { headers: { Authorization: `Bearer ${residentToken}` } }
  );

  assert(cancelRes.status === 200, 'Resident cancelled own booking (HTTP 200)');
  assert(cancelRes.data.data.status === 'CANCELLED', 'Status changed to CANCELLED');

  // STEP 16: Slot freed check: Re-booking freed slot succeeds
  console.log('\n[Step 16] Verifying cancelled slot is immediately free for reservation...');
  const rebookRes = await axios.post(
    `${API_BASE}/bookings`,
    {
      facilityId: tennisCourtId,
      startTime: tennisStart.toISOString(),
      endTime: tennisEnd.toISOString(),
      guestsCount: 2,
      purpose: 'Re-booked Morning Match after slot freed',
    },
    { headers: { Authorization: `Bearer ${residentToken}` } }
  );
  assert(rebookRes.status === 201, 'Re-booking cancelled slot succeeded without collision (HTTP 201)');

  // Clean up the re-booked reservation
  await prisma.booking.delete({ where: { id: rebookRes.data.data.id } });

  // STEP 17: Admin bookings overview & KPI analytics
  console.log('\n[Step 17] Admin retrieves bookings ledger & KPI analytics...');
  const adminOverviewRes = await axios.get(`${API_BASE}/bookings/admin?buildingId=${testBuildingId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });

  assert(adminOverviewRes.status === 200, 'Admin retrieved bookings ledger (HTTP 200)');
  assert(adminOverviewRes.data.data.metrics.totalFacilities >= 2, 'KPI metrics include total facilities');
  assert(adminOverviewRes.data.data.metrics.confirmedCount >= 1, 'KPI metrics include confirmed bookings');
  assert(adminOverviewRes.data.data.metrics.totalRevenue >= 2500, 'KPI metrics include confirmed booking revenue');

  // STEP 18: Security officer view of today's confirmed events
  console.log('\n[Step 18] Security Officer retrieves today\'s confirmed events...');
  const securityEventsRes = await axios.get(`${API_BASE}/bookings/today-events?buildingId=${testBuildingId}`, {
    headers: { Authorization: `Bearer ${securityToken}` },
  });
  assert(securityEventsRes.status === 200, 'Security retrieved today\'s events (HTTP 200)');
  assert(Array.isArray(securityEventsRes.data.data), 'Returns events array');

  // STEP 19: Availability Checker
  console.log('\n[Step 19] Testing Slot Availability calendar query...');
  const availDateStr = targetDate.toISOString().slice(0, 10);
  const availRes = await axios.get(`${API_BASE}/bookings/availability/${partyHallId}?date=${availDateStr}`, {
    headers: { Authorization: `Bearer ${residentToken}` },
  });
  assert(availRes.status === 200, 'Retrieved facility slot availability (HTTP 200)');
  assert(availRes.data.data.reservedSlots.length >= 1, 'Availability shows confirmed reserved slot');

  // STEP 20: RBAC - Resident blocked from creating facilities
  console.log('\n[Step 20] RBAC check: Resident blocked from creating facilities...');
  let residentFacilityBlocked = false;
  try {
    await axios.post(
      `${API_BASE}/bookings/facilities`,
      {
        buildingId: testBuildingId,
        name: 'Unauthorized Resident Lounge',
        type: 'OTHER',
        capacity: 10,
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );
  } catch (err: any) {
    if (err.response?.status === 403) {
      residentFacilityBlocked = true;
    }
  }
  assert(residentFacilityBlocked, 'Resident forbidden from creating facilities (HTTP 403)');

  // STEP 21: RBAC - Staff blocked from reviewing bookings
  console.log('\n[Step 21] RBAC check: Staff blocked from reviewing bookings...');
  let staffReviewBlocked = false;
  try {
    await axios.patch(
      `${API_BASE}/bookings/${testBookingId}/review`,
      { action: 'APPROVE' },
      { headers: { Authorization: `Bearer ${staffToken}` } }
    );
  } catch (err: any) {
    if (err.response?.status === 403) {
      staffReviewBlocked = true;
    }
  }
  assert(staffReviewBlocked, 'Staff forbidden from reviewing bookings (HTTP 403)');

  // STEP 22: RBAC - Staff blocked from creating bookings
  console.log('\n[Step 22] RBAC check: Staff blocked from creating resident bookings...');
  let staffBookingBlocked = false;
  try {
    await axios.post(
      `${API_BASE}/bookings`,
      {
        facilityId: tennisCourtId,
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        guestsCount: 1,
      },
      { headers: { Authorization: `Bearer ${staffToken}` } }
    );
  } catch (err: any) {
    if (err.response?.status === 403) {
      staffBookingBlocked = true;
    }
  }
  assert(staffBookingBlocked, 'Staff forbidden from booking amenities (HTTP 403)');

  // STEP 23: Clean up test data
  console.log('\n[Step 23] Cleaning up test bookings and facilities...');
  await prisma.booking.deleteMany({
    where: {
      facilityId: { in: [partyHallId, tennisCourtId] },
    },
  });
  await prisma.facility.deleteMany({
    where: {
      id: { in: [partyHallId, tennisCourtId] },
    },
  });
  assert(true, 'Test facilities and bookings cleaned up successfully');

  console.log('\n========================================================================');
  console.log(`   PHASE 16 TEST RESULTS: ${passedTests} / ${totalTests} PASSED (100%)`);
  console.log('========================================================================\n');
}

run()
  .catch((err) => {
    console.error('\nFATAL TEST FAILURE:', err.response?.data || err.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
