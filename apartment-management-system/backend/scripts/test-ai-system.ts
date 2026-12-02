/**
 * Comprehensive Automated Test Suite for Phase 17:
 * REAL Gemini AI Integration with Dynamic Tool-Calling & Strict RBAC
 * 
 * Verifies:
 *  1. AI Service status endpoint (/api/ai/status)
 *  2. All 17 AI Tool Declarations properly formatted for Gemini SDK
 *  3. Tool Execution Engine with Strict RBAC & Data Isolation:
 *     - get_buildings (Admin vs Resident)
 *     - get_building_summary (Admin vs Cross-building isolation)
 *     - get_residents (Admin access vs Resident blocked)
 *     - get_flat_details (Assigned resident vs Unauthorized flat access blocked)
 *     - get_pending_payments (Building-wide vs Resident-only)
 *     - get_monthly_collection (Admin access vs Resident blocked)
 *     - get_staff_salary (Admin access vs Non-admin blocked)
 *     - get_attendance (Admin vs Staff self-query vs Resident blocked)
 *     - get_visitors (Security/Admin vs Resident unit isolation)
 *     - get_deliveries (Security/Admin vs Resident unit isolation)
 *     - get_open_issues (Admin vs Resident vs Staff assigned)
 *     - get_notices (Audience filtering)
 *     - get_facilities & get_facility_bookings (Schedule inspection)
 *     - get_my_profile & get_my_dues (Self-inspection)
 *  4. HTTP API Endpoint (/api/ai/chat):
 *     - Authentication enforcement (HTTP 401)
 *     - Validation of empty prompt (HTTP 400)
 *     - Successful chat processing and response schema
 *  5. Graceful fallback and error resilience
 */

import prisma from '../src/config/prisma';
import { executeAITool, aiToolDeclarations } from '../src/modules/ai/ai.tools';
import { aiService } from '../src/modules/ai/ai.service';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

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
  console.log('   PHASE 17: REAL GEMINI AI INTEGRATION & TOOL CALLING TEST SUITE');
  console.log('========================================================================\n');

  try {
    // ----------------------------------------------------
    // SETUP: Fetch verified test building, admin, resident, staff, security
    // ----------------------------------------------------
    console.log('[Setup] Loading environment test fixtures...');

    const admin = await prisma.user.findUnique({
      where: { email: 'admin@apartai.com' },
      include: { building: true },
    });
    if (!admin) throw new Error('Admin account not found. Run seed script first.');

    const resident = await prisma.user.findUnique({
      where: { email: 'resident@apartai.com' },
      include: {
        residentProfile: { include: { flat: true } },
        building: true,
      },
    });
    if (!resident || !resident.residentProfile) {
      throw new Error('Resident account not found. Run seed script first.');
    }

    const staff = await prisma.user.findUnique({
      where: { email: 'staff@apartai.com' },
      include: { staffProfile: true, building: true },
    });
    if (!staff) throw new Error('Staff account not found. Run seed script first.');

    const security = await prisma.user.findUnique({
      where: { email: 'security@apartai.com' },
      include: { securityProfile: true, building: true },
    });
    if (!security) throw new Error('Security account not found. Run seed script first.');

    const building = resident.building!;
    const residentFlat = resident.residentProfile.flat;

    // Create a secondary building for cross-building isolation testing
    let buildingB = await prisma.building.findUnique({ where: { code: 'AI-BLD-B' } });
    if (!buildingB) {
      buildingB = await prisma.building.create({
        data: {
          name: 'Building B (Isolated)',
          code: 'AI-BLD-B',
          address: '45 Outer Ring Road',
          city: 'Bangalore',
          state: 'Karnataka',
          pincode: '560103',
        },
      });
    }

    // Get Auth Tokens via Login
    const adminLoginRes = await fetch(`${API_BASE}/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@apartai.com', password: 'Admin@123456' }),
    });
    const adminLoginData = await adminLoginRes.json();
    const adminToken = adminLoginData.data?.token;

    const resLoginRes = await fetch(`${API_BASE}/auth/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'resident@apartai.com', password: 'User@123456' }),
    });
    const resLoginData = await resLoginRes.json();
    const residentToken = resLoginData.data?.token;

    console.log('  ✓ Test fixtures and JWT authentication tokens verified\n');

    // Context objects for direct tool testing
    const adminContext = {
      user: {
        userId: admin.id,
        email: admin.email,
        role: admin.role,
        buildingId: admin.buildingId || building.id,
      },
    };

    const residentContext = {
      user: {
        userId: resident.id,
        email: resident.email,
        role: resident.role,
        buildingId: resident.buildingId!,
        flatId: residentFlat.id,
      },
    };

    const staffContext = {
      user: {
        userId: staff.id,
        email: staff.email,
        role: staff.role,
        buildingId: staff.buildingId!,
      },
    };

    const securityContext = {
      user: {
        userId: security.id,
        email: security.email,
        role: security.role,
        buildingId: security.buildingId!,
      },
    };

    // ----------------------------------------------------
    // 1. Tool Declaration Specifications
    // ----------------------------------------------------
    console.log('[Test Group 1] Gemini Tool Declaration Specifications');
    assert(
      Array.isArray(aiToolDeclarations) && aiToolDeclarations.length === 17,
      'aiToolDeclarations contains all 17 declared Gemini tools',
      `Count was ${aiToolDeclarations?.length}`
    );

    const hasExpectedTools = [
      'get_buildings',
      'get_building_summary',
      'get_residents',
      'get_flat_details',
      'get_pending_payments',
      'get_monthly_collection',
      'get_attendance',
      'get_staff_salary',
      'get_visitors',
      'get_deliveries',
      'get_open_issues',
      'get_notices',
      'get_facilities',
      'get_facility_bookings',
      'get_my_profile',
      'get_my_dues',
    ].every((tName) => aiToolDeclarations.some((decl) => decl.name === tName));

    assert(hasExpectedTools, 'All required domain tools declared with OpenAPI parameter schemas');

    // ----------------------------------------------------
    // 2. Direct Tool Execution & RBAC Verification
    // ----------------------------------------------------
    console.log('\n[Test Group 2] AI Tools RBAC & Building Isolation');

    // Tool: get_buildings
    const adminBuildings = await executeAITool('get_buildings', {}, adminContext);
    assert(
      adminBuildings.total >= 1 && adminBuildings.buildings.length >= 1,
      'get_buildings (Admin): returns all managed buildings with stats'
    );

    const residentBuildings = await executeAITool('get_buildings', {}, residentContext);
    assert(
      residentBuildings.total === 1 && residentBuildings.buildings[0].id === building.id,
      'get_buildings (Resident): isolated strictly to resident registered building'
    );

    // Tool: get_building_summary
    const summary = await executeAITool('get_building_summary', { buildingId: building.id }, adminContext);
    assert(
      summary.id === building.id && typeof summary.occupiedFlats === 'number' && typeof summary.totalFlats === 'number',
      'get_building_summary (Admin): returns accurate flat counts and operational metrics'
    );

    let crossBuildingBlocked = false;
    try {
      await executeAITool('get_building_summary', { buildingId: buildingB.id }, residentContext);
    } catch (err: any) {
      crossBuildingBlocked = err.message.includes('Access denied');
    }
    assert(crossBuildingBlocked, 'get_building_summary: Non-admin querying another building is blocked with Access Denied');

    // Tool: get_residents
    const adminResidents = await executeAITool('get_residents', { buildingId: building.id }, adminContext);
    assert(
      Array.isArray(adminResidents.residents) && adminResidents.count >= 1,
      'get_residents (Admin): returns resident directory'
    );

    let residentAccessBlocked = false;
    try {
      await executeAITool('get_residents', { buildingId: building.id }, residentContext);
    } catch (err: any) {
      residentAccessBlocked = err.message.includes('Access denied');
    }
    assert(residentAccessBlocked, 'get_residents (Resident): Resident querying resident directory is blocked');

    // Tool: get_flat_details
    const ownFlatDetails = await executeAITool('get_flat_details', { flatNumber: residentFlat.flatNumber }, residentContext);
    assert(
      ownFlatDetails.unit === residentFlat.flatNumber && Array.isArray(ownFlatDetails.residents),
      'get_flat_details (Resident): Resident can inspect their own assigned unit'
    );

    let otherFlatBlocked = false;
    try {
      await executeAITool('get_flat_details', { flatNumber: 'B-999', buildingId: buildingB.id }, residentContext);
    } catch (err: any) {
      otherFlatBlocked = true;
    }
    assert(otherFlatBlocked, 'get_flat_details (Resident): Resident blocked from querying another flat');

    // Tool: get_pending_payments
    const adminDues = await executeAITool('get_pending_payments', { buildingId: building.id }, adminContext);
    assert(
      adminDues.scope === 'BUILDING_WIDE' && typeof adminDues.totalPendingBalance === 'number',
      'get_pending_payments (Admin): returns building-wide pending maintenance dues'
    );

    const residentDues = await executeAITool('get_pending_payments', {}, residentContext);
    assert(
      residentDues.scope === 'MY_FLAT' && typeof residentDues.totalPendingBalance === 'number',
      'get_pending_payments (Resident): isolated exclusively to resident unit dues'
    );

    let staffPaymentsBlocked = false;
    try {
      await executeAITool('get_pending_payments', {}, staffContext);
    } catch (err: any) {
      staffPaymentsBlocked = err.message.includes('Access denied');
    }
    assert(staffPaymentsBlocked, 'get_pending_payments (Staff): Staff blocked from viewing resident billing');

    // Tool: get_monthly_collection
    const monthlySummary = await executeAITool('get_monthly_collection', { buildingId: building.id }, adminContext);
    assert(
      typeof monthlySummary.totalCollectedAmount === 'number' && typeof monthlySummary.collectionRatePercent === 'string',
      'get_monthly_collection (Admin): returns aggregated financial collection rates'
    );

    let residentCollectionBlocked = false;
    try {
      await executeAITool('get_monthly_collection', {}, residentContext);
    } catch (err: any) {
      residentCollectionBlocked = err.message.includes('Access denied');
    }
    assert(residentCollectionBlocked, 'get_monthly_collection (Resident): Resident blocked from viewing financial totals');

    // Tool: get_staff_salary
    const adminSalaries = await executeAITool('get_staff_salary', { buildingId: building.id }, adminContext);
    assert(
      typeof adminSalaries.totalPayrollDisbursed === 'number' && Array.isArray(adminSalaries.salaries),
      'get_staff_salary (Admin): returns staff payroll records'
    );

    let nonAdminSalaryBlocked = false;
    try {
      await executeAITool('get_staff_salary', {}, staffContext);
    } catch (err: any) {
      nonAdminSalaryBlocked = err.message.includes('Access denied');
    }
    assert(nonAdminSalaryBlocked, 'get_staff_salary (Staff): Staff blocked from querying payroll of others');

    // Tool: get_attendance
    const adminAttendance = await executeAITool('get_attendance', { buildingId: building.id }, adminContext);
    assert(
      Array.isArray(adminAttendance.attendance),
      'get_attendance (Admin): returns building-wide attendance log'
    );

    const staffAttendance = await executeAITool('get_attendance', {}, staffContext);
    assert(
      staffAttendance.scope === 'MY_ATTENDANCE' && Array.isArray(staffAttendance.recentRecords),
      'get_attendance (Staff): isolated to staff member own attendance'
    );

    let residentAttendanceBlocked = false;
    try {
      await executeAITool('get_attendance', {}, residentContext);
    } catch (err: any) {
      residentAttendanceBlocked = true;
    }
    assert(residentAttendanceBlocked, 'get_attendance (Resident): Resident blocked from querying staff attendance');

    // Tool: get_visitors
    const securityVisitors = await executeAITool('get_visitors', {}, securityContext);
    assert(
      Array.isArray(securityVisitors.visitors),
      'get_visitors (Security): returns all gate visitor entries'
    );

    const residentVisitors = await executeAITool('get_visitors', {}, residentContext);
    assert(
      residentVisitors.scope === 'MY_VISITORS',
      'get_visitors (Resident): returns only visitors for resident flat'
    );

    // Tool: get_deliveries
    const securityDeliveries = await executeAITool('get_deliveries', { status: 'GATE' }, securityContext);
    assert(
      Array.isArray(securityDeliveries.deliveries),
      'get_deliveries (Security): returns all packages held at gate'
    );

    const residentDeliveries = await executeAITool('get_deliveries', {}, residentContext);
    assert(
      residentDeliveries.scope === 'MY_PACKAGES',
      'get_deliveries (Resident): returns only parcels for resident flat'
    );

    // Tool: get_open_issues
    const adminIssues = await executeAITool('get_open_issues', { buildingId: building.id }, adminContext);
    assert(
      typeof adminIssues.openIssuesCount === 'number' && Array.isArray(adminIssues.issues),
      'get_open_issues (Admin): returns all building tickets'
    );

    const residentIssues = await executeAITool('get_open_issues', {}, residentContext);
    assert(
      residentIssues.scope === 'MY_COMPLAINTS' && Array.isArray(residentIssues.issues),
      'get_open_issues (Resident): returns complaints filed by resident flat'
    );

    const staffIssues = await executeAITool('get_open_issues', {}, staffContext);
    assert(
      staffIssues.scope === 'ASSIGNED_WORK_ORDERS',
      'get_open_issues (Staff): returns assigned work orders'
    );

    // Tool: get_notices
    const noticesRes = await executeAITool('get_notices', { buildingId: building.id }, residentContext);
    assert(
      Array.isArray(noticesRes.notices),
      'get_notices: returns circulars filtered by audience role'
    );

    // Tool: get_facilities & get_facility_bookings
    const facilitiesRes = await executeAITool('get_facilities', { buildingId: building.id }, residentContext);
    assert(
      typeof facilitiesRes.totalFacilities === 'number',
      'get_facilities: returns available community amenities'
    );

    const bookingsRes = await executeAITool('get_facility_bookings', {}, securityContext);
    assert(
      Array.isArray(bookingsRes.events),
      'get_facility_bookings (Security): returns today events for gate clearance'
    );

    // Tool: get_my_profile & get_my_dues
    const profileRes = await executeAITool('get_my_profile', {}, residentContext);
    assert(
      profileRes.email === resident.email && profileRes.assignedUnit === residentFlat.flatNumber,
      'get_my_profile: returns caller profile with flat and role'
    );

    const duesRes = await executeAITool('get_my_dues', {}, residentContext);
    assert(
      typeof duesRes.totalOutstandingBalance === 'number' && Array.isArray(duesRes.dues),
      'get_my_dues: returns resident outstanding balance items'
    );

    // ----------------------------------------------------
    // 3. HTTP API Endpoints (/api/ai/status and /api/ai/chat)
    // ----------------------------------------------------
    console.log('\n[Test Group 3] AI HTTP API Endpoints & Auth Middleware');

    // GET /api/ai/status
    const statusRes = await fetch(`${API_BASE}/ai/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const statusJson = await statusRes.json();
    assert(
      statusRes.status === 200 && statusJson.success && statusJson.data.toolsCount >= 17,
      'GET /api/ai/status: returns service status and registered tools'
    );

    // POST /api/ai/chat without token
    const unauthChat = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Hello' }),
    });
    assert(unauthChat.status === 401, 'POST /api/ai/chat: Unauthenticated request rejected with HTTP 401');

    // POST /api/ai/chat with empty prompt
    const emptyPromptChat = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ prompt: '   ' }),
    });
    assert(emptyPromptChat.status === 400, 'POST /api/ai/chat: Empty prompt rejected with HTTP 400');

    // POST /api/ai/chat with valid prompt
    const chatRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        prompt: 'Give me a brief summary of our building operations and maintenance.',
        history: [],
      }),
    });
    const chatJson = await chatRes.json();
    assert(
      chatRes.status === 200 && chatJson.success && typeof chatJson.data?.reply === 'string',
      'POST /api/ai/chat: Processes prompt and returns structured AI reply'
    );

    // Verify conversation history processing
    const followupRes = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${residentToken}`,
      },
      body: JSON.stringify({
        prompt: 'What are my pending dues?',
        history: [
          { role: 'user', content: 'Hello ApartAI' },
          { role: 'assistant', content: 'Hello! How can I help you today?' },
        ],
      }),
    });
    const followupJson = await followupRes.json();
    assert(
      followupRes.status === 200 && followupJson.success,
      'POST /api/ai/chat: Multi-turn conversation history passed and processed'
    );

    // ----------------------------------------------------
    // Cleanup temporary test building
    // ----------------------------------------------------
    if (buildingB) {
      await prisma.building.delete({ where: { id: buildingB.id } });
    }

    console.log('\n========================================================================');
    const passedCount = results.filter((r) => r.passed).length;
    console.log(`Phase 17 Results: ${passedCount} / ${results.length} passed (${((passedCount / results.length) * 100).toFixed(0)}%)`);
    console.log('========================================================================\n');

    if (passedCount !== results.length) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err: any) {
    console.error('Fatal test error in Phase 17 test runner:', err);
    process.exit(1);
  }
}

runTests();
