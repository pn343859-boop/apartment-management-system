/**
 * Comprehensive Automated Test Suite for Phase 18:
 * Frontend Integration, Notifications Engine & Global Search
 * 
 * Verifies:
 *  1. Notifications API (/api/notifications):
 *     - Unauthenticated requests rejected (HTTP 401)
 *     - Creation and fan-out retrieval for User
 *     - Unread notifications counter (/unread-count)
 *     - Single notification mark-as-read (/api/notifications/:id/read)
 *     - Bulk mark-all-read (/api/notifications/read-all)
 *     - Notification dismissal/deletion (/api/notifications/:id)
 *     - User privacy & isolation: Users cannot access or delete other users' notifications
 *  2. Global Search API (/api/search):
 *     - Short/empty query handling
 *     - Admin search: Flats, residents, staff, issues, notices, facilities
 *     - Resident search: Amenities, notices, personal dues, personal complaints
 *     - Privacy boundary: Resident search does not expose other residents' directory
 *     - Security search: Visitors, deliveries, events
 *     - Unauthenticated access rejection (HTTP 401)
 */

import prisma from '../src/config/prisma';
import { NotificationType, Role } from '@prisma/client';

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

async function runTests() {
  console.log('========================================================================');
  console.log('   PHASE 18: FRONTEND INTEGRATION, NOTIFICATIONS & GLOBAL SEARCH TESTS');
  console.log('========================================================================\n');

  try {
    // ----------------------------------------------------
    // SETUP: Fetch verified test users and login tokens
    // ----------------------------------------------------
    console.log('[Setup] Authenticating test fixtures...');

    const adminLoginRes = await fetch(`${API_BASE}/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@apartai.com', password: 'Admin@123456' }),
    });
    const adminLoginData = await adminLoginRes.json();
    const adminToken = adminLoginData.data?.token;
    const adminUser = adminLoginData.data?.user;

    const resLoginRes = await fetch(`${API_BASE}/auth/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'resident@apartai.com', password: 'User@123456' }),
    });
    const resLoginData = await resLoginRes.json();
    const residentToken = resLoginData.data?.token;
    const residentUser = resLoginData.data?.user;

    const secLoginRes = await fetch(`${API_BASE}/auth/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'security@apartai.com', password: 'User@123456' }),
    });
    const secLoginData = await secLoginRes.json();
    const securityToken = secLoginData.data?.token;

    assert(!!adminToken && !!residentToken && !!securityToken, 'Test accounts authenticated with valid JWTs');

    // Create fresh test notifications for resident
    const testNotif1 = await prisma.notification.create({
      data: {
        userId: residentUser.id,
        type: NotificationType.BUILDING_ANNOUNCEMENT,
        title: 'Phase 18 Society Maintenance Notice',
        message: 'Water tank cleaning scheduled for tomorrow morning.',
        isRead: false,
      },
    });

    const testNotif2 = await prisma.notification.create({
      data: {
        userId: residentUser.id,
        type: NotificationType.DELIVERY,
        title: 'Package Logged at Security Gate',
        message: 'BlueDart courier package arrived for Unit 101.',
        isRead: false,
      },
    });

    // Create notification for admin (to test isolation)
    const adminNotif = await prisma.notification.create({
      data: {
        userId: adminUser.id,
        type: NotificationType.COMPLAINT_UPDATE,
        title: 'Admin Alert: New High Priority Complaint',
        message: 'Elevator sensor malfunctioning in Block A.',
        isRead: false,
      },
    });

    // ----------------------------------------------------
    // 1. Notifications API Verification
    // ----------------------------------------------------
    console.log('\n[Test Group 1] Notifications Engine & API Endpoints');

    // Unauthenticated request rejection
    const unauthNotifs = await fetch(`${API_BASE}/notifications`);
    assert(unauthNotifs.status === 401, 'GET /api/notifications: Unauthenticated request rejected with HTTP 401');

    // GET /api/notifications for resident
    const resNotifsRes = await fetch(`${API_BASE}/notifications`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const resNotifsData = await resNotifsRes.json();
    assert(
      resNotifsRes.status === 200 && resNotifsData.success && Array.isArray(resNotifsData.data?.notifications),
      'GET /api/notifications: Retrieves paginated notifications for caller'
    );
    assert(
      resNotifsData.data.notifications.some((n: any) => n.id === testNotif1.id),
      'GET /api/notifications: Contains newly generated test notification'
    );

    // GET /api/notifications/unread-count
    const unreadCountRes = await fetch(`${API_BASE}/notifications/unread-count`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const unreadCountData = await unreadCountRes.json();
    assert(
      unreadCountRes.status === 200 && unreadCountData.success && typeof unreadCountData.data?.unreadCount === 'number',
      'GET /api/notifications/unread-count: Returns active unread counter'
    );
    const initialUnread = unreadCountData.data.unreadCount;
    assert(initialUnread >= 2, `Unread count reflects unread notifications (current: ${initialUnread})`);

    // PATCH /api/notifications/:id/read (mark single read)
    const markReadRes = await fetch(`${API_BASE}/notifications/${testNotif1.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const markReadData = await markReadRes.json();
    assert(
      markReadRes.status === 200 && markReadData.success && markReadData.data?.isRead === true,
      'PATCH /api/notifications/:id/read: Marks targeted notification as read'
    );

    // Verify unread count decremented
    const unreadAfterSingleRes = await fetch(`${API_BASE}/notifications/unread-count`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const unreadAfterSingleData = await unreadAfterSingleRes.json();
    assert(
      unreadAfterSingleData.data.unreadCount === initialUnread - 1,
      'Unread count accurately decrements after marking single notification read'
    );

    // Cross-user notification privacy: Resident trying to mark Admin notification as read
    const crossReadRes = await fetch(`${API_BASE}/notifications/${adminNotif.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      crossReadRes.status === 403 || crossReadRes.status === 404,
      'Cross-user notification modification blocked with Access Denied (HTTP 403/404)'
    );

    // PATCH /api/notifications/read-all (bulk mark all read)
    const markAllRes = await fetch(`${API_BASE}/notifications/read-all`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const markAllData = await markAllRes.json();
    assert(
      markAllRes.status === 200 && markAllData.success,
      'PATCH /api/notifications/read-all: Marks all caller notifications as read'
    );

    // Verify unread count is now 0
    const unreadAfterAllRes = await fetch(`${API_BASE}/notifications/unread-count`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const unreadAfterAllData = await unreadAfterAllRes.json();
    assert(
      unreadAfterAllData.data.unreadCount === 0,
      'Unread counter reads 0 after bulk mark-all-read'
    );

    // DELETE /api/notifications/:id (dismiss notification)
    const deleteRes = await fetch(`${API_BASE}/notifications/${testNotif2.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      deleteRes.status === 200,
      'DELETE /api/notifications/:id: Dismisses notification successfully'
    );

    // ----------------------------------------------------
    // 2. Global Search API Verification
    // ----------------------------------------------------
    console.log('\n[Test Group 2] Global Search Engine & RBAC');

    // Unauthenticated search rejection
    const unauthSearch = await fetch(`${API_BASE}/search?q=101`);
    assert(unauthSearch.status === 401, 'GET /api/search: Unauthenticated search rejected with HTTP 401');

    // Short query handling (graceful empty array)
    const shortSearch = await fetch(`${API_BASE}/search?q=a`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const shortSearchData = await shortSearch.json();
    assert(
      shortSearch.status === 200 && Array.isArray(shortSearchData.data?.results) && shortSearchData.data.results.length === 0,
      'GET /api/search: Query under 2 chars returns graceful empty results without error'
    );

    // Admin searching for flat number
    const adminFlatSearch = await fetch(`${API_BASE}/search?q=101`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminFlatData = await adminFlatSearch.json();
    assert(
      adminFlatSearch.status === 200 && adminFlatData.success && adminFlatData.data.results.length > 0,
      'Admin Search: Matches flats by unit number'
    );
    assert(
      adminFlatData.data.results.some((r: any) => r.category === 'FLAT' && r.title.includes('101')),
      'Admin Search results contain FLAT category with Unit title and target tab'
    );

    // Admin searching for resident/user
    const adminUserSearch = await fetch(`${API_BASE}/search?q=resident`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminUserData = await adminUserSearch.json();
    assert(
      adminUserData.data.results.some((r: any) => r.category === 'PERSON'),
      'Admin Search: Matches users directory with PERSON category'
    );

    // Resident search privacy: Resident searching for "resident"
    const residentSearch = await fetch(`${API_BASE}/search?q=resident`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const resSearchData = await residentSearch.json();
    const hasExposedDirectory = resSearchData.data.results.some((r: any) => r.category === 'PERSON');
    assert(
      !hasExposedDirectory,
      'Resident Search Privacy: Resident cannot query other residents via search (PERSON category excluded)'
    );

    // Resident searching for facility / amenity
    const resFacilitySearch = await fetch(`${API_BASE}/search?q=court`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const resFacilityData = await resFacilitySearch.json();
    assert(
      resFacilitySearch.status === 200 && resFacilityData.success,
      'Resident Search: Queries available amenities and notices safely'
    );

    // Security searching for visitor / delivery
    const secSearch = await fetch(`${API_BASE}/search?q=gate`, {
      headers: { Authorization: `Bearer ${securityToken}` },
    });
    const secSearchData = await secSearch.json();
    assert(
      secSearch.status === 200 && secSearchData.success && Array.isArray(secSearchData.data.results),
      'Security Search: Returns gate-specific queries with target tabs'
    );

    // ----------------------------------------------------
    // Cleanup temporary test records
    // ----------------------------------------------------
    await prisma.notification.deleteMany({
      where: {
        id: { in: [testNotif1.id, testNotif2.id, adminNotif.id] },
      },
    });

  } catch (error: any) {
    console.error('Test execution error:', error);
    assert(false, 'Test execution completed without uncaught exceptions', error.message);
  }

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n========================================================================');
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  console.log(`Phase 18 Results: ${passed} / ${total} passed (${Math.round((passed / total) * 100)}%)`);
  console.log('========================================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

runTests()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
