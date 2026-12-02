import axios from 'axios';
import prisma from '../src/config/prisma';
import { IssueCategory, IssuePriority, IssueStatus, NotificationType, Role } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';

async function testComplaintsSystem() {
  console.log('🧪 Starting Phase 14 Complaints & Maintenance Work Orders System Test Suite...\n');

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
    // 0. Setup: Log in Admin, Resident, and Staff
    console.log('0. Authenticating test users...');
    const adminLogin = await axios.post(`${BASE_URL}/auth/admin/login`, {
      email: 'admin@apartai.com',
      password: 'Admin@123456',
    });
    const adminToken = adminLogin.data.data.token;
    const adminUser = adminLogin.data.data.user;

    const residentLogin = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'resident@apartai.com',
      password: 'User@123456',
    });
    const residentToken = residentLogin.data.data.token;
    const residentUser = residentLogin.data.data.user;

    const staffLogin = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'staff@apartai.com',
      password: 'User@123456',
    });
    const staffToken = staffLogin.data.data.token;
    const staffUser = staffLogin.data.data.user;

    const bldA = await prisma.building.findUnique({ where: { code: 'BLD-A' } });
    if (!bldA) throw new Error('Building BLD-A not found');

    const flatA101 = await prisma.flat.findFirst({
      where: { buildingId: bldA.id, flatNumber: 'A-101' },
    });
    if (!flatA101) throw new Error('Flat A-101 not found');

    // 1. Resident reports a new maintenance issue (POST /api/issues)
    console.log('\n1. Testing Resident Ticket Reporting (POST /api/issues)...');
    const reportRes = await axios.post(
      `${BASE_URL}/issues`,
      {
        title: 'Master bathroom mixer tap leaking',
        description: 'Water dripping continuously from hot water knob valve causing dampness.',
        category: 'PLUMBING',
        priority: 'HIGH',
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );

    assert(
      reportRes.status === 201 &&
        reportRes.data.data.id &&
        reportRes.data.data.status === 'OPEN' &&
        reportRes.data.data.category === 'PLUMBING' &&
        reportRes.data.data.priority === 'HIGH' &&
        reportRes.data.data.flat?.flatNumber === 'A-101',
      'Resident reported maintenance ticket successfully with OPEN status'
    );
    const createdIssueId = reportRes.data.data.id;

    // 2. Database verification: Issue persisted
    const dbIssue = await prisma.issue.findUnique({
      where: { id: createdIssueId },
    });
    assert(
      dbIssue !== null && dbIssue.reporterId === residentUser.id && dbIssue.status === IssueStatus.OPEN,
      'Issue record correctly persisted in PostgreSQL database'
    );

    // 3. Admin received in-app notification
    const adminNotif = await prisma.notification.findFirst({
      where: {
        userId: adminUser.id,
        type: NotificationType.COMPLAINT_UPDATE,
        title: { contains: 'Master bathroom mixer tap leaking' },
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(adminNotif !== null, 'Society admin received in-app alert for new maintenance ticket');

    // 4. Audit log verification: CREATE_ISSUE
    const createAudit = await prisma.auditLog.findFirst({
      where: {
        userId: residentUser.id,
        action: 'CREATE_ISSUE',
        resourceId: createdIssueId,
      },
    });
    assert(createAudit !== null, 'Immutable audit log recorded for CREATE_ISSUE');

    // 5. Admin queries issues list with filters
    console.log('\n2. Testing Admin Issue Listing & Filters (GET /api/issues)...');
    const listRes = await axios.get(`${BASE_URL}/issues?buildingId=${bldA.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      listRes.status === 200 &&
        Array.isArray(listRes.data.data) &&
        listRes.data.data.some((i: any) => i.id === createdIssueId),
      'Admin retrieved list of issues including newly reported ticket'
    );

    // 6. Category filter test
    const categoryRes = await axios.get(
      `${BASE_URL}/issues?buildingId=${bldA.id}&category=PLUMBING`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      categoryRes.status === 200 &&
        categoryRes.data.data.every((i: any) => i.category === 'PLUMBING'),
      'Category filter correctly isolated PLUMBING tickets'
    );

    // 7. Complaints Statistics & SLA Metrics (GET /api/issues/stats)
    console.log('\n3. Testing Admin Complaints Statistics & SLA Metrics...');
    const statsRes = await axios.get(`${BASE_URL}/issues/stats?buildingId=${bldA.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      statsRes.status === 200 &&
        statsRes.data.data.overview.totalTickets >= 1 &&
        statsRes.data.data.overview.openCount >= 1 &&
        statsRes.data.data.categoryBreakdown.PLUMBING >= 1 &&
        Array.isArray(statsRes.data.data.technicianWorkload),
      'Admin stats endpoint returns comprehensive metrics and technician workload'
    );

    // 8. Admin assigns technician to ticket (PATCH /api/issues/:id/assign)
    console.log('\n4. Testing Technician Assignment (PATCH /api/issues/:id/assign)...');
    const assignRes = await axios.patch(
      `${BASE_URL}/issues/${createdIssueId}/assign`,
      {
        technicianId: staffUser.id,
        notes: 'Assigned to senior plumber on morning shift',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      assignRes.status === 200 &&
        assignRes.data.data.assignedTo?.name === staffUser.name &&
        assignRes.data.data.status === 'IN_PROGRESS',
      'Admin successfully assigned technician and transitioned status to IN_PROGRESS'
    );

    // 9. Staff received assignment notification
    const staffNotif = await prisma.notification.findFirst({
      where: {
        userId: staffUser.id,
        type: NotificationType.COMPLAINT_UPDATE,
        title: { contains: 'Work Order Assigned' },
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(staffNotif !== null, 'Technician received in-app work order assignment notification');

    // 10. Resident received technician allocation notification
    const resAssignNotif = await prisma.notification.findFirst({
      where: {
        userId: residentUser.id,
        type: NotificationType.COMPLAINT_UPDATE,
        title: 'Technician Assigned',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      resAssignNotif !== null && resAssignNotif.message.includes(staffUser.name),
      'Reporting resident received notification with assigned technician name'
    );

    // 11. Audit log verification: ASSIGN_ISSUE
    const assignAudit = await prisma.auditLog.findFirst({
      where: {
        userId: adminUser.id,
        action: 'ASSIGN_ISSUE',
        resourceId: createdIssueId,
      },
    });
    assert(assignAudit !== null, 'Immutable audit log recorded for ASSIGN_ISSUE');

    // 12. Resolution notes enforcement validation
    console.log('\n5. Testing Resolution Validation & Completion...');
    try {
      await axios.patch(
        `${BASE_URL}/issues/${createdIssueId}/status`,
        { status: 'RESOLVED' }, // missing resolution
        { headers: { Authorization: `Bearer ${staffToken}` } }
      );
      assert(false, 'Resolving without resolution notes should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 400 &&
          err.response?.data?.message?.includes('Resolution notes are required'),
        'Attempt to mark RESOLVED without resolution notes blocked with HTTP 400'
      );
    }

    // 13. Technician completes work and marks RESOLVED
    const resolveRes = await axios.patch(
      `${BASE_URL}/issues/${createdIssueId}/status`,
      {
        status: 'RESOLVED',
        resolution: 'Replaced faulty ceramic cartridge valve disc and tightened pipe coupling. Zero leak observed.',
      },
      { headers: { Authorization: `Bearer ${staffToken}` } }
    );
    assert(
      resolveRes.status === 200 &&
        resolveRes.data.data.status === 'RESOLVED',
      'Technician successfully resolved maintenance work order with detailed resolution notes'
    );

    // 14. Resident received RESOLVED notification
    const resResolveNotif = await prisma.notification.findFirst({
      where: {
        userId: residentUser.id,
        type: NotificationType.COMPLAINT_UPDATE,
        title: 'Maintenance Issue Resolved',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      resResolveNotif !== null && resResolveNotif.message.includes('Replaced faulty ceramic'),
      'Resident received notification that ticket is resolved with technician resolution notes'
    );

    // 15. Resident submits satisfaction rating and feedback (POST /api/issues/:id/feedback)
    console.log('\n6. Testing Resident Satisfaction Rating & Feedback...');
    const feedbackRes = await axios.post(
      `${BASE_URL}/issues/${createdIssueId}/feedback`,
      {
        rating: 5,
        feedback: 'Plumber arrived on time and solved the leakage cleanly. Very polite and professional!',
      },
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );
    assert(
      feedbackRes.status === 200 &&
        feedbackRes.data.data.status === 'CLOSED' &&
        feedbackRes.data.data.rating === 5 &&
        feedbackRes.data.data.closedAt !== null,
      'Resident verified resolution, submitted 5-star rating, and transitioned ticket to CLOSED'
    );

    // 16. Audit log check: ISSUE_FEEDBACK
    const feedbackAudit = await prisma.auditLog.findFirst({
      where: {
        userId: residentUser.id,
        action: 'ISSUE_FEEDBACK',
        resourceId: createdIssueId,
      },
    });
    assert(feedbackAudit !== null, 'Immutable audit log recorded for ISSUE_FEEDBACK');

    // 17. Technician received resident feedback notification
    const techFeedbackNotif = await prisma.notification.findFirst({
      where: {
        userId: staffUser.id,
        type: NotificationType.COMPLAINT_UPDATE,
        title: 'Resident Feedback Received',
      },
      orderBy: { createdAt: 'desc' },
    });
    assert(
      techFeedbackNotif !== null && techFeedbackNotif.message.includes('5-star rating'),
      'Technician received notification with resident 5-star rating'
    );

    // 18. RBAC: Resident blocked from assigning technician (HTTP 403)
    console.log('\n7. Testing Security & Role-Based Access Control...');
    try {
      await axios.patch(
        `${BASE_URL}/issues/${createdIssueId}/assign`,
        { technicianId: staffUser.id },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Resident assigning technician should fail');
    } catch (err: any) {
      assert(err.response?.status === 403, 'RBAC: Resident blocked from assigning technician (HTTP 403)');
    }

    // 19. RBAC: Staff blocked from accessing admin complaints stats (HTTP 403)
    try {
      await axios.get(`${BASE_URL}/issues/stats`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      assert(false, 'Staff accessing stats should fail');
    } catch (err: any) {
      assert(err.response?.status === 403, 'RBAC: Staff blocked from accessing admin complaints stats (HTTP 403)');
    }

    // 20. Updated stats reflecting closed ticket and 5-star satisfaction score
    console.log('\n8. Verifying Final Updated SLA Analytics...');
    const finalStatsRes = await axios.get(`${BASE_URL}/issues/stats?buildingId=${bldA.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      finalStatsRes.status === 200 &&
        finalStatsRes.data.data.overview.closedCount >= 1 &&
        finalStatsRes.data.data.overview.averageRating >= 4.0,
      'Final stats reflect closed tickets and updated resident satisfaction average'
    );

  } catch (error: any) {
    console.error('❌ Test execution encountered an unhandled error:', error.response?.data || error.message);
    assert(false, 'Test suite execution error', error.message);
  } finally {
    console.log(`\n========================================`);
    console.log(`Phase 14 Test Results: ${passed} / ${total} passed (${Math.round((passed / total) * 100)}%)`);
    console.log(`========================================\n`);
    await prisma.$disconnect();
    if (passed !== total) {
      process.exit(1);
    }
  }
}

testComplaintsSystem();
