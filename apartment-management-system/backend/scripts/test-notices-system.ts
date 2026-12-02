/**
 * Phase 15: Notice Board, Community Announcements & Emergency Broadcasts System Test Suite
 * End-to-end integration test validating:
 * 1. Admin notice publication (regular & emergency broadcasts)
 * 2. Instant notification fan-out across target audiences (Residents, Staff, Security)
 * 3. Immutable audit logging (CREATE_NOTICE, EMERGENCY_BROADCAST, UPDATE_NOTICE, DELETE_NOTICE)
 * 4. Active emergency broadcast banner detection
 * 5. Multi-role audience privacy isolation (RESIDENTS vs STAFF vs SECURITY vs ALL)
 * 6. Pinned notices prioritization
 * 7. Resident acknowledgment & readership tracking
 * 8. Admin readership inspection (who acknowledged, flat number, timestamp)
 * 9. Admin notice analytics & SLA statistics
 * 10. Update & delete notice lifecycle
 * 11. Security & RBAC enforcement
 */

import axios from 'axios';
import { PrismaClient, NoticeAudience, NoticeCategory, NoticePriority, Role } from '@prisma/client';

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

let testNoticeId = '';
let emergencyNoticeId = '';
let staffNoticeId = '';

let passedTests = 0;
let totalTests = 0;

function pass(message: string) {
  passedTests++;
  totalTests++;
  console.log(`✅ [PASS] ${message}`);
}

function fail(message: string, error?: any) {
  totalTests++;
  console.error(`❌ [FAIL] ${message}`);
  if (error) {
    if (error.response?.data) {
      console.error('Response data:', error.response.data);
    } else {
      console.error(error.message || error);
    }
  }
  process.exit(1);
}

async function runTests() {
  console.log('🧪 Starting Phase 15 Notice Board & Emergency Broadcasts Test Suite...\n');

  try {
    // 0. Authenticate users
    console.log('0. Authenticating test users...');
    const adminRes = await axios.post(`${API_BASE}/auth/admin/login`, {
      email: 'admin@apartai.com',
      password: 'Admin@123456',
    });
    adminToken = adminRes.data.data.token;
    adminUserId = adminRes.data.data.user.id;
    testBuildingId = adminRes.data.data.user.buildingId;

    if (!testBuildingId) {
      const bld = await prisma.building.findFirst({ where: { code: 'BLD-A' } });
      testBuildingId = bld!.id;
    }

    const residentRes = await axios.post(`${API_BASE}/auth/user/login`, {
      email: 'resident@apartai.com',
      password: 'User@123456',
    });
    residentToken = residentRes.data.data.token;
    residentUserId = residentRes.data.data.user.id;

    const staffRes = await axios.post(`${API_BASE}/auth/user/login`, {
      email: 'staff@apartai.com',
      password: 'User@123456',
    });
    staffToken = staffRes.data.data.token;
    staffUserId = staffRes.data.data.user.id;

    const securityRes = await axios.post(`${API_BASE}/auth/user/login`, {
      email: 'security@apartai.com',
      password: 'User@123456',
    });
    securityToken = securityRes.data.data.token;
    securityUserId = securityRes.data.data.user.id;

    // 1. Admin publishes a standard community notice
    console.log('\n1. Testing Standard Notice Publication (POST /api/notices)...');
    const noticePayload = {
      title: 'Annual General Body Meeting 2026',
      content: 'All apartment owners and residents are cordially invited to the AGM at the Clubhouse on Saturday at 10:00 AM.',
      audience: 'ALL',
      priority: 'NORMAL',
      category: 'EVENT',
      isPinned: true,
      buildingId: testBuildingId,
    };

    const pubRes = await axios.post(`${API_BASE}/notices`, noticePayload, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    if (pubRes.status === 201 && pubRes.data.success && pubRes.data.data.id) {
      testNoticeId = pubRes.data.data.id;
      pass('Admin published standard community notice successfully');
    } else {
      fail('Failed to publish notice', pubRes.data);
    }

    // Verify DB persistence
    const dbNotice = await prisma.notice.findUnique({ where: { id: testNoticeId } });
    if (dbNotice && dbNotice.isPinned === true && dbNotice.category === NoticeCategory.EVENT) {
      pass('Notice record correctly persisted with pinned flag and category');
    } else {
      fail('Notice record mismatch in database');
    }

    // Verify notification fan-out to resident
    const residentNotif = await prisma.notification.findFirst({
      where: {
        userId: residentUserId,
        title: { contains: 'Annual General Body Meeting' },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (residentNotif) {
      pass('Resident received in-app announcement notification');
    } else {
      fail('Resident did not receive announcement notification');
    }

    // Verify immutable audit log
    const auditLog = await prisma.auditLog.findFirst({
      where: {
        userId: adminUserId,
        action: 'CREATE_NOTICE',
        resourceId: testNoticeId,
      },
    });
    if (auditLog) {
      pass('Immutable audit log recorded for CREATE_NOTICE');
    } else {
      fail('Audit log missing for CREATE_NOTICE');
    }

    // 2. Admin publishes an Emergency Broadcast
    console.log('\n2. Testing Emergency Broadcast Publication (POST /api/notices with isEmergency=true)...');
    const emergencyPayload = {
      title: 'CRITICAL: MAIN WATER PIPELINE BURST',
      content: 'Severe pipeline rupture detected in Block A basement. Water supply suspended immediately for 3 hours for emergency pipe replacement.',
      audience: 'ALL',
      category: 'EMERGENCY',
      isEmergency: true,
      buildingId: testBuildingId,
    };

    const emergRes = await axios.post(`${API_BASE}/notices`, emergencyPayload, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    if (emergRes.status === 201 && emergRes.data.data.isEmergency === true && emergRes.data.data.priority === 'URGENT') {
      emergencyNoticeId = emergRes.data.data.id;
      pass('Emergency broadcast created with enforced URGENT priority and isEmergency flag');
    } else {
      fail('Failed to publish emergency broadcast', emergRes.data);
    }

    // Verify fan-out of emergency notifications
    const emergResidentNotif = await prisma.notification.findFirst({
      where: {
        userId: residentUserId,
        title: { contains: 'EMERGENCY ALERT' },
      },
      orderBy: { createdAt: 'desc' },
    });
    const emergStaffNotif = await prisma.notification.findFirst({
      where: {
        userId: staffUserId,
        title: { contains: 'EMERGENCY ALERT' },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (emergResidentNotif && emergStaffNotif) {
      pass('Emergency notifications immediately fanned out to both Residents and Staff');
    } else {
      fail('Emergency notifications not received by all target roles');
    }

    // Verify audit log for emergency broadcast
    const emergAudit = await prisma.auditLog.findFirst({
      where: {
        userId: adminUserId,
        action: 'EMERGENCY_BROADCAST',
        resourceId: emergencyNoticeId,
      },
    });
    if (emergAudit) {
      pass('Immutable audit log recorded for EMERGENCY_BROADCAST');
    } else {
      fail('Audit log missing for EMERGENCY_BROADCAST');
    }

    // 3. Testing Active Emergency Broadcast Banner endpoint
    console.log('\n3. Testing Active Emergency Banner Query (GET /api/notices/emergency)...');
    const bannerRes = await axios.get(`${API_BASE}/notices/emergency`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });

    if (bannerRes.status === 200 && bannerRes.data.data?.id === emergencyNoticeId) {
      pass('Resident successfully retrieved active emergency broadcast banner');
      if (bannerRes.data.data.isAcknowledgedByCurrentUser === false) {
        pass('Emergency banner correctly indicates not yet acknowledged by resident');
      } else {
        fail('Banner should initially indicate unacknowledged');
      }
    } else {
      fail('Failed to retrieve emergency banner', bannerRes.data);
    }

    // 4. Testing Multi-Role Audience Isolation
    console.log('\n4. Testing Audience Isolation & Privacy...');
    // Create Staff-only notice
    const staffNoticeRes = await axios.post(
      `${API_BASE}/notices`,
      {
        title: 'Maintenance Team Internal Briefing',
        content: 'Technical staff meeting in the facility control room at 4:00 PM for pump room maintenance.',
        audience: 'STAFF',
        priority: 'HIGH',
        category: 'MAINTENANCE',
        buildingId: testBuildingId,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    staffNoticeId = staffNoticeRes.data.data.id;

    // Staff queries notices: should see the staff notice
    const staffListRes = await axios.get(`${API_BASE}/notices`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const staffSeesIt = staffListRes.data.data.some((n: any) => n.id === staffNoticeId);
    if (staffSeesIt) {
      pass('Staff successfully receives notices targeted to STAFF audience');
    } else {
      fail('Staff unable to view staff-targeted notice');
    }

    // Resident queries notices: must NOT see the staff notice
    const residentListRes = await axios.get(`${API_BASE}/notices`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    const residentSeesStaffNotice = residentListRes.data.data.some((n: any) => n.id === staffNoticeId);
    if (!residentSeesStaffNotice) {
      pass('Audience isolation verified: Resident blocked from viewing internal STAFF notice');
    } else {
      fail('Security breach: Resident was able to view private staff notice');
    }

    // Verify pinned notice ordering: Pinned AGM notice should be at the very top of the list
    if (residentListRes.data.data[0]?.isPinned === true || residentListRes.data.data[0]?.isEmergency === true) {
      pass('Notice board order places Pinned and Emergency notices at top of roster');
    } else {
      fail('Notice ordering failed: Pinned/Emergency notice not prioritized');
    }

    // 5. Testing Notice Acknowledgment & Read Tracking
    console.log('\n5. Testing Notice Acknowledgment (POST /api/notices/:id/acknowledge)...');
    const ackRes = await axios.post(
      `${API_BASE}/notices/${emergencyNoticeId}/acknowledge`,
      {},
      { headers: { Authorization: `Bearer ${residentToken}` } }
    );

    if (ackRes.status === 200 && ackRes.data.data.acknowledged === true) {
      pass('Resident successfully acknowledged emergency notice');
    } else {
      fail('Notice acknowledgment failed', ackRes.data);
    }

    // Verify DB acknowledgment record
    const dbAck = await prisma.noticeAcknowledgment.findUnique({
      where: {
        noticeId_userId: {
          noticeId: emergencyNoticeId,
          userId: residentUserId,
        },
      },
    });
    if (dbAck) {
      pass('Notice acknowledgment record persisted in PostgreSQL');
    } else {
      fail('NoticeAcknowledgment not found in database');
    }

    // Re-check emergency banner: should now show isAcknowledgedByCurrentUser = true
    const updatedBannerRes = await axios.get(`${API_BASE}/notices/emergency`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    if (updatedBannerRes.data.data.isAcknowledgedByCurrentUser === true) {
      pass('Emergency banner status reflects user acknowledgment state');
    } else {
      fail('Emergency banner does not show acknowledged status');
    }

    // 6. Testing Notice Details & Admin Readership Inspection
    console.log('\n6. Testing Notice Details & Readership Breakdown...');
    // Admin inspects emergency notice details
    const adminDetailRes = await axios.get(`${API_BASE}/notices/${emergencyNoticeId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    if (
      adminDetailRes.status === 200 &&
      adminDetailRes.data.data.acknowledgments &&
      adminDetailRes.data.data.acknowledgments.length > 0
    ) {
      const ackRecord = adminDetailRes.data.data.acknowledgments[0];
      if (ackRecord.user.email === 'resident@apartai.com') {
        pass('Admin detail view returns full readership breakdown with resident details');
      } else {
        fail('Admin detail did not identify the acknowledging resident');
      }
    } else {
      fail('Admin unable to inspect notice acknowledgments', adminDetailRes.data);
    }

    // Non-admin inspects details: user list should be omitted
    const residentDetailRes = await axios.get(`${API_BASE}/notices/${emergencyNoticeId}`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    if (residentDetailRes.status === 200 && !residentDetailRes.data.data.acknowledgments) {
      pass('Privacy verified: Non-admin notice detail omits other users acknowledgment list');
    } else {
      fail('Non-admin received other users personal readership data');
    }

    // 7. Testing Admin Notice Statistics & Analytics
    console.log('\n7. Testing Notice Analytics (GET /api/notices/stats)...');
    const statsRes = await axios.get(`${API_BASE}/notices/stats?buildingId=${testBuildingId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    if (
      statsRes.status === 200 &&
      statsRes.data.data.totalNotices >= 3 &&
      statsRes.data.data.emergencyNotices >= 1 &&
      statsRes.data.data.totalAcknowledgments >= 1 &&
      statsRes.data.data.byCategory &&
      statsRes.data.data.byAudience
    ) {
      pass('Admin notice analytics returns comprehensive publication metrics, category breakdown, and readership stats');
    } else {
      fail('Notice statistics endpoint failed or returned incomplete data', statsRes.data);
    }

    // 8. Testing Notice Update Lifecycle (PATCH /api/notices/:id)
    console.log('\n8. Testing Notice Update & Audit Log...');
    const updateRes = await axios.patch(
      `${API_BASE}/notices/${testNoticeId}`,
      {
        title: 'Annual General Body Meeting 2026 (Updated Venue)',
        content: 'Venue shifted to the Main Lawn to accommodate more residents.',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );

    if (updateRes.status === 200 && updateRes.data.data.title.includes('Updated Venue')) {
      pass('Admin updated notice title and details successfully');
    } else {
      fail('Failed to update notice', updateRes.data);
    }

    const updateAudit = await prisma.auditLog.findFirst({
      where: {
        userId: adminUserId,
        action: 'UPDATE_NOTICE',
        resourceId: testNoticeId,
      },
    });
    if (updateAudit) {
      pass('Immutable audit log recorded for UPDATE_NOTICE');
    } else {
      fail('Audit log missing for UPDATE_NOTICE');
    }

    // 9. Testing Notice Deletion (DELETE /api/notices/:id)
    console.log('\n9. Testing Notice Deletion...');
    // Create temporary notice to delete
    const tempNotice = await axios.post(
      `${API_BASE}/notices`,
      {
        title: 'Temporary Lost Pet Alert',
        content: 'Golden retriever found near gate 2.',
        audience: 'ALL',
        buildingId: testBuildingId,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const tempId = tempNotice.data.data.id;

    const delRes = await axios.delete(`${API_BASE}/notices/${tempId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    if (delRes.status === 200 && delRes.data.data.deleted === true) {
      pass('Admin deleted notice successfully');
    } else {
      fail('Failed to delete notice', delRes.data);
    }

    const delAudit = await prisma.auditLog.findFirst({
      where: {
        userId: adminUserId,
        action: 'DELETE_NOTICE',
        resourceId: tempId,
      },
    });
    if (delAudit) {
      pass('Immutable audit log recorded for DELETE_NOTICE');
    } else {
      fail('Audit log missing for DELETE_NOTICE');
    }

    // 10. Testing Security & Role-Based Access Control
    console.log('\n10. Testing Security & Role-Based Access Control...');
    // Resident tries to publish notice -> 403
    try {
      await axios.post(
        `${API_BASE}/notices`,
        {
          title: 'Unauthorized Resident Notice',
          content: 'This should be blocked.',
          buildingId: testBuildingId,
        },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      fail('RBAC failed: Resident was allowed to publish notice');
    } catch (err: any) {
      if (err.response?.status === 403) {
        pass('RBAC: Resident blocked from publishing notice (HTTP 403)');
      } else {
        fail('Unexpected error for resident publish', err);
      }
    }

    // Staff tries to access admin stats -> 403
    try {
      await axios.get(`${API_BASE}/notices/stats?buildingId=${testBuildingId}`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      fail('RBAC failed: Staff was allowed to access notice stats');
    } catch (err: any) {
      if (err.response?.status === 403) {
        pass('RBAC: Staff blocked from accessing admin notice statistics (HTTP 403)');
      } else {
        fail('Unexpected error for staff stats access', err);
      }
    }

    // Resident tries to access private staff notice details directly by ID -> 403
    try {
      await axios.get(`${API_BASE}/notices/${staffNoticeId}`, {
        headers: { Authorization: `Bearer ${residentToken}` },
      });
      fail('RBAC failed: Resident was allowed to view staff notice detail');
    } catch (err: any) {
      if (err.response?.status === 403) {
        pass('RBAC: Resident blocked from viewing private staff notice detail (HTTP 403)');
      } else {
        fail('Unexpected error for resident viewing staff notice', err);
      }
    }

    console.log('\n========================================');
    console.log(`Phase 15 Test Results: ${passedTests} / ${totalTests} passed (${Math.round((passedTests / totalTests) * 100)}%)`);
    console.log('========================================\n');
  } catch (error: any) {
    fail('Unhandled test failure', error);
  } finally {
    await prisma.$disconnect();
  }
}

runTests();
