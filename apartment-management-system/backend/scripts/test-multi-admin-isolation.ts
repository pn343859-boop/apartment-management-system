/**
 * Comprehensive Multi-Admin Registration & Apartment-Level Isolation Test Suite
 * Validates all 12 test cases + security & backward compatibility checks.
 */

import axios from 'axios';
import prisma from '../src/config/prisma';
import { executeAITool } from '../src/modules/ai/ai.tools';
import { Role } from '@prisma/client';

const BASE_URL = 'http://localhost:5001/api';
axios.defaults.timeout = 8000;

async function runMultiAdminTests() {
  console.log('========================================================================');
  console.log('   MULTI-ADMIN REGISTRATION & TENANT ISOLATION TEST SUITE');
  console.log('========================================================================\n');

  let passed = 0;
  let total = 0;

  const assert = (condition: boolean, name: string, detail?: string) => {
    total++;
    if (condition) {
      console.log(`✅ [PASS] ${name}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
    }
  };

  // Track temporary test records for clean teardown
  const createdUserIds: string[] = [];
  const createdBuildingIds: string[] = [];

  try {
    const ts = Date.now();
    const adminAEmail = `admina_${ts}@greenresidency.com`;
    const adminBEmail = `adminb_${ts}@blueresidency.com`;
    const resAEmail = `residenta_${ts}@greenresidency.com`;
    const resBEmail = `residentb_${ts}@blueresidency.com`;

    // ------------------------------------------------------------------
    // TEST CASE 1: Existing admin logs in successfully
    // ------------------------------------------------------------------
    console.log('[Test Case 1] Existing admin login...');
    const existingAdminLogin = await axios.post(`${BASE_URL}/auth/admin/login`, {
      email: 'admin@apartai.com',
      password: 'Admin@123456',
    });
    const existingAdminToken = existingAdminLogin.data.data.token;
    assert(
      existingAdminLogin.status === 200 &&
        !!existingAdminToken &&
        existingAdminLogin.data.data.user.role === 'ADMIN',
      'Test Case 1: Existing admin (admin@apartai.com) logs in successfully'
    );

    // ------------------------------------------------------------------
    // TEST CASE 2: Existing staff, resident, and security logins work
    // ------------------------------------------------------------------
    console.log('\n[Test Case 2] Existing staff, resident, and security logins...');
    const [resLogin, staffLogin, secLogin] = await Promise.all([
      axios.post(`${BASE_URL}/auth/user/login`, {
        email: 'resident@apartai.com',
        password: 'User@123456',
      }),
      axios.post(`${BASE_URL}/auth/user/login`, {
        email: 'staff@apartai.com',
        password: 'User@123456',
      }),
      axios.post(`${BASE_URL}/auth/user/login`, {
        email: 'security@apartai.com',
        password: 'User@123456',
      }),
    ]);
    assert(
      resLogin.data.data.user.role === 'RESIDENT' &&
        staffLogin.data.data.user.role === 'STAFF' &&
        secLogin.data.data.user.role === 'SECURITY',
      'Test Case 2: Existing resident, staff, and security logins continue working'
    );

    // ------------------------------------------------------------------
    // TEST CASE 11 (Pre-check): Existing records preserved after migration
    // ------------------------------------------------------------------
    const bldAExisting = await prisma.building.findUnique({ where: { code: 'BLD-A' } });
    const bldBExisting = await prisma.building.findUnique({ where: { code: 'BLD-B' } });
    assert(
      !!bldAExisting &&
        !!bldBExisting &&
        bldAExisting.ownerId === existingAdminLogin.data.data.user.id,
      'Test Case 11: Existing buildings (BLD-A, BLD-B) preserved and owned by existing admin'
    );

    // ------------------------------------------------------------------
    // Security Validation Checks on Admin Registration Endpoint
    // ------------------------------------------------------------------
    console.log('\n[Security Checks] Validation on /api/auth/admin/register...');
    try {
      await axios.post(`${BASE_URL}/auth/admin/register`, {
        location: 'Bengaluru',
        apartmentName: 'Test Apt',
        fullName: 'Bad Actor',
        email: 'not-an-email',
        password: 'Password123',
        confirmPassword: 'Password123',
      });
      assert(false, 'Invalid email should be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Invalid email format rejected (400)');
    }

    try {
      await axios.post(`${BASE_URL}/auth/admin/register`, {
        location: 'Bengaluru',
        apartmentName: 'Test Apt',
        fullName: 'Mismatch User',
        email: `mismatch_${ts}@example.com`,
        password: 'Password123',
        confirmPassword: 'DifferentPassword',
      });
      assert(false, 'Mismatched passwords should be rejected');
    } catch (err: any) {
      assert(err.response?.status === 400, 'Password/Confirm Password mismatch rejected (400)');
    }

    try {
      await axios.post(`${BASE_URL}/auth/admin/register`, {
        location: 'Bengaluru',
        apartmentName: 'Hack Apt',
        fullName: 'Privilege Escalator',
        email: `hack_${ts}@example.com`,
        password: 'Password123',
        confirmPassword: 'Password123',
        buildingId: bldAExisting!.id,
        role: 'ADMIN',
      });
      assert(false, 'Manipulated request body with buildingId/role should be rejected');
    } catch (err: any) {
      assert(
        err.response?.status === 400,
        'Manipulated request body injecting buildingId/role rejected (400)'
      );
    }

    // ------------------------------------------------------------------
    // TEST CASE 3: Register Admin A (Green Residency) & Admin B (Blue Residency)
    // ------------------------------------------------------------------
    console.log('\n[Test Case 3] Registering Admin A and Admin B...');
    const regARes = await axios.post(`${BASE_URL}/auth/admin/register`, {
      location: 'Whitefield, Bengaluru',
      apartmentName: 'Green Residency',
      fullName: 'Admin A User',
      email: adminAEmail,
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    const adminAId = regARes.data.data.user.id;
    const buildingAId = regARes.data.data.user.buildingId;
    createdUserIds.push(adminAId);
    createdBuildingIds.push(buildingAId);

    const regBRes = await axios.post(`${BASE_URL}/auth/admin/register`, {
      location: 'Indiranagar, Bengaluru',
      apartmentName: 'Blue Residency',
      fullName: 'Admin B User',
      email: adminBEmail,
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    const adminBId = regBRes.data.data.user.id;
    const buildingBId = regBRes.data.data.user.buildingId;
    createdUserIds.push(adminBId);
    createdBuildingIds.push(buildingBId);

    assert(
      regARes.status === 201 &&
        regBRes.status === 201 &&
        buildingAId !== buildingBId &&
        regBRes.data.data.user.building.name === 'Blue Residency',
      'Test Case 3: Admin A & Admin B registered with separate isolated apartments'
    );

    // Duplicate email rejection
    try {
      await axios.post(`${BASE_URL}/auth/admin/register`, {
        location: 'Koramangala, Bengaluru',
        apartmentName: 'Dup Apt',
        fullName: 'Duplicate User',
        email: adminBEmail,
        password: 'Password@123',
        confirmPassword: 'Password@123',
      });
      assert(false, 'Duplicate email should be rejected');
    } catch (err: any) {
      assert(err.response?.status === 409, 'Duplicate email registration rejected (409)');
    }

    // Verify password is hashed in DB (never plain-text)
    const adminBDB = await prisma.user.findUnique({ where: { id: adminBId } });
    assert(
      !!adminBDB &&
        adminBDB.passwordHash !== 'Password@123' &&
        adminBDB.passwordHash.startsWith('$2'),
      'Password hashed securely with bcrypt in database'
    );

    // ------------------------------------------------------------------
    // TEST CASE 4: Admin B logs in and receives empty apartment dashboard
    // ------------------------------------------------------------------
    console.log('\n[Test Case 4] Admin B logs in & inspects empty apartment dashboard...');
    const [loginARes, loginBRes] = await Promise.all([
      axios.post(`${BASE_URL}/auth/admin/login`, {
        email: adminAEmail,
        password: 'Password@123',
      }),
      axios.post(`${BASE_URL}/auth/admin/login`, {
        email: adminBEmail,
        password: 'Password@123',
      }),
    ]);
    const tokenA = loginARes.data.data.token;
    const tokenB = loginBRes.data.data.token;

    const bldListB = await axios.get(`${BASE_URL}/buildings`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const dashB = await axios.get(`${BASE_URL}/buildings/${buildingBId}/dashboard`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const flatsB = await axios.get(`${BASE_URL}/flats/building/${buildingBId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });

    assert(
      bldListB.data.data.length === 1 &&
        bldListB.data.data[0].id === buildingBId &&
        dashB.data.data.totalFlats === 0 &&
        dashB.data.data.occupiedFlats === 0 &&
        dashB.data.data.totalStaff === 0 &&
        dashB.data.data.totalPaid === 0 &&
        dashB.data.data.totalPending === 0 &&
        dashB.data.data.activeComplaints === 0 &&
        flatsB.data.data.length === 0,
      'Test Case 4: Admin B sees ONLY Blue Residency and starts with a completely empty workspace'
    );

    // Also verify existing super-admin cannot see Admin A or Admin B apartments
    const existingAdminBlds = await axios.get(`${BASE_URL}/buildings`, {
      headers: { Authorization: `Bearer ${existingAdminToken}` },
    });
    assert(
      !existingAdminBlds.data.data.some((b: any) => b.id === buildingAId || b.id === buildingBId),
      'Existing admin does not see newly registered Admin A or Admin B apartments'
    );

    // ------------------------------------------------------------------
    // TEST CASE 5, 8, 9, 10: Flats, Passkeys, and Resident Onboarding
    // ------------------------------------------------------------------
    console.log('\n[Test Cases 5, 8, 9, 10] Flats, Passkeys & Cross-Tenant Passkey Isolation...');
    const flatARes = await axios.post(
      `${BASE_URL}/flats`,
      { buildingId: buildingAId, flatNumber: 'G-101', floor: 1, bhkType: '2BHK', areaSqFt: 1200 },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const flatAId = flatARes.data.data.id;

    const flatBRes = await axios.post(
      `${BASE_URL}/flats`,
      { buildingId: buildingBId, flatNumber: 'B-101', floor: 1, bhkType: '3BHK', areaSqFt: 1500 },
      { headers: { Authorization: `Bearer ${tokenB}` } }
    );
    const flatBId = flatBRes.data.data.id;

    // Test Case 8: Admin A generates passkey & resident joins Admin A's apartment
    const invARes = await axios.post(
      `${BASE_URL}/invitations`,
      { buildingId: buildingAId, role: 'RESIDENT', flatId: flatAId, expiresInDays: 7 },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const passkeyA = invARes.data.data.token;

    const acceptARes = await axios.post(`${BASE_URL}/auth/accept-invitation`, {
      token: passkeyA,
      name: 'Resident Green A',
      email: resAEmail,
      password: 'User@123456',
    });
    createdUserIds.push(acceptARes.data.data.user.id);
    assert(
      acceptARes.status === 201 &&
        acceptARes.data.data.user.buildingId === buildingAId &&
        acceptARes.data.data.user.flatId === flatAId,
      'Test Case 8: Passkey from Admin A registers resident strictly into Admin A apartment'
    );

    // Test Case 9: Admin B generates passkey & resident joins Admin B's apartment
    const invBRes = await axios.post(
      `${BASE_URL}/invitations`,
      { buildingId: buildingBId, role: 'RESIDENT', flatId: flatBId, expiresInDays: 7 },
      { headers: { Authorization: `Bearer ${tokenB}` } }
    );
    const passkeyB = invBRes.data.data.token;

    const acceptBRes = await axios.post(`${BASE_URL}/auth/accept-invitation`, {
      token: passkeyB,
      name: 'Resident Blue B',
      email: resBEmail,
      password: 'User@123456',
    });
    createdUserIds.push(acceptBRes.data.data.user.id);
    assert(
      acceptBRes.status === 201 &&
        acceptBRes.data.data.user.buildingId === buildingBId &&
        acceptBRes.data.data.user.flatId === flatBId,
      'Test Case 9: Passkey from Admin B registers resident strictly into Admin B apartment'
    );

    // Test Case 5: Both admins see only their own residents/flats
    const flatsAAfter = await axios.get(`${BASE_URL}/flats/building/${buildingAId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const flatsBAfter = await axios.get(`${BASE_URL}/flats/building/${buildingBId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(
      flatsAAfter.data.data.length === 1 &&
        flatsAAfter.data.data[0].primaryOwner === 'Resident Green A' &&
        flatsBAfter.data.data.length === 1 &&
        flatsBAfter.data.data[0].primaryOwner === 'Resident Blue B',
      'Test Case 5: Admin A and Admin B maintain separate residents & flats'
    );

    // Test Case 10: Admin A passkey cannot register into Admin B's apartment; Admin A cannot generate passkey for Admin B's building
    const invA2Res = await axios.post(
      `${BASE_URL}/invitations`,
      { buildingId: buildingAId, role: 'STAFF', expiresInDays: 7 },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const passkeyA2 = invA2Res.data.data.token;
    const verifyA2 = await axios.get(`${BASE_URL}/invitations/verify/${passkeyA2}`);
    assert(
      verifyA2.data.data.building.id === buildingAId && verifyA2.data.data.building.id !== buildingBId,
      'Test Case 10a: Passkey from Admin A is permanently bound to Admin A apartment'
    );

    let crossPasskeyGenBlocked = false;
    try {
      await axios.post(
        `${BASE_URL}/invitations`,
        { buildingId: buildingBId, role: 'RESIDENT', flatId: flatBId, expiresInDays: 7 },
        { headers: { Authorization: `Bearer ${tokenA}` } }
      );
    } catch (err: any) {
      crossPasskeyGenBlocked = err.response?.status === 403;
    }
    assert(
      crossPasskeyGenBlocked,
      'Test Case 10b: Admin A blocked from generating passkeys for Admin B apartment (403)'
    );

    // ------------------------------------------------------------------
    // TEST CASE 6 & 7: Cross-Apartment Isolation across All Endpoints
    // ------------------------------------------------------------------
    console.log('\n[Test Cases 6 & 7] Cross-tenant API isolation checks...');

    // Create Charge, Notice, Facility in Admin A's apartment
    console.log('  Creating charge in Admin A apartment...');
    const chargeARes = await axios.post(
      `${BASE_URL}/payments/charges`,
      {
        buildingId: buildingAId,
        flatId: flatAId,
        type: 'MAINTENANCE',
        title: 'Green Residency Monthly Fee',
        amount: 3500,
        dueDate: new Date(Date.now() + 10 * 86400000).toISOString(),
      },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const chargeAId = chargeARes.data.data.id;

    console.log('  Creating notice in Admin A apartment...');
    const noticeARes = await axios.post(
      `${BASE_URL}/notices`,
      {
        buildingId: buildingAId,
        title: 'Green Residency Secret AGM',
        content: 'Confidential AGM notice for Green Residency only.',
        audience: 'ALL',
      },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const noticeAId = noticeARes.data.data.id;

    // Test Case 6: Admin A cannot access Admin B's building/flats/search
    console.log('  Checking Admin A -> Admin B blocked...');
    const checksAtoB: boolean[] = [];
    for (const reqFn of [
      () => axios.get(`${BASE_URL}/buildings/${buildingBId}`, { headers: { Authorization: `Bearer ${tokenA}` } }),
      () => axios.get(`${BASE_URL}/buildings/${buildingBId}/dashboard`, { headers: { Authorization: `Bearer ${tokenA}` } }),
      () => axios.get(`${BASE_URL}/flats/building/${buildingBId}`, { headers: { Authorization: `Bearer ${tokenA}` } }),
      () => axios.get(`${BASE_URL}/flats/${flatBId}`, { headers: { Authorization: `Bearer ${tokenA}` } }),
      () => axios.put(`${BASE_URL}/flats/${flatBId}`, { bhkType: '4BHK' }, { headers: { Authorization: `Bearer ${tokenA}` } }),
    ]) {
      try {
        await reqFn();
        checksAtoB.push(false);
      } catch (err: any) {
        checksAtoB.push(err.response?.status === 403);
      }
    }
    const searchAbyA = await axios.get(`${BASE_URL}/search?q=Resident%20Blue`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    checksAtoB.push(searchAbyA.data.data.results.length === 0);

    assert(
      checksAtoB.every(Boolean),
      'Test Case 6: Admin A cannot access or mutate Admin B residents/flats/dashboard/search'
    );

    // Test Case 7: Admin B cannot access Admin A's payments, notices, staff, attendance, payroll, complaints
    const checksBtoA: boolean[] = [];
    for (const reqFn of [
      () => axios.get(`${BASE_URL}/payments/admin/overview?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.patch(`${BASE_URL}/payments/admin/charges/${chargeAId}/waive`, { reason: 'Cross tenant attack' }, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/notices?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/notices/${noticeAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.delete(`${BASE_URL}/notices/${noticeAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/attendance/admin/overview?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/attendance/leaves/admin?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/payroll/admin/overview?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/issues?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/issues/stats?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/bookings/admin?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      () => axios.get(`${BASE_URL}/invitations?buildingId=${buildingAId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
    ]) {
      try {
        await reqFn();
        checksBtoA.push(false);
      } catch (err: any) {
        checksBtoA.push(err.response?.status === 403);
      }
    }
    assert(
      checksBtoA.every(Boolean),
      'Test Case 7: Admin B blocked (403) from all of Admin A payments, notices, attendance, payroll, issues, bookings, and invitations'
    );

    // ------------------------------------------------------------------
    // TEST CASE 12: AI Chatbot Isolation
    // ------------------------------------------------------------------
    console.log('\n[Test Case 12] AI tool-calling & chatbot apartment isolation...');
    const adminBCtx = {
      user: { userId: adminBId, email: adminBEmail, role: Role.ADMIN, buildingId: buildingBId },
    };

    const aiBuildingsB = await executeAITool('get_buildings', {}, adminBCtx);
    const aiResidentsB = await executeAITool('get_residents', {}, adminBCtx);
    const aiPaymentsB = await executeAITool('get_pending_payments', {}, adminBCtx);
    const aiNoticesB = await executeAITool('get_notices', {}, adminBCtx);

    let aiCrossBuildingBlocked = false;
    try {
      await executeAITool('get_residents', { buildingId: buildingAId }, adminBCtx);
    } catch (err: any) {
      aiCrossBuildingBlocked = err.message.includes('Access denied');
    }

    const aiChatB = await axios.post(
      `${BASE_URL}/ai/chat`,
      { prompt: 'Show all residents and pending payments' },
      { headers: { Authorization: `Bearer ${tokenB}` } }
    );
    const replyB = String(aiChatB.data.data.reply || '');

    assert(
      aiBuildingsB.total === 1 &&
        aiBuildingsB.buildings[0].id === buildingBId &&
        aiResidentsB.count === 1 &&
        aiResidentsB.residents[0].email === resBEmail &&
        aiPaymentsB.count === 0 &&
        aiNoticesB.count === 0 &&
        aiCrossBuildingBlocked &&
        !replyB.includes('Resident Green A') &&
        !replyB.includes('Green Residency'),
      'Test Case 12: AI chatbot and tools strictly return only Admin B apartment data and block cross-apartment queries'
    );

    // ------------------------------------------------------------------
    // Cleanup temporary test records
    // ------------------------------------------------------------------
    console.log('\n[Cleanup] Removing temporary test apartments & accounts...');
    await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.residentProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.adminProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.invitation.deleteMany({ where: { buildingId: { in: createdBuildingIds } } });
    await prisma.charge.deleteMany({ where: { buildingId: { in: createdBuildingIds } } });
    await prisma.notice.deleteMany({ where: { buildingId: { in: createdBuildingIds } } });
    await prisma.flat.deleteMany({ where: { buildingId: { in: createdBuildingIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.building.deleteMany({ where: { id: { in: createdBuildingIds } } });

    console.log('\n========================================================================');
    console.log(`🎉 Multi-Admin Isolation Test Results: ${passed} / ${total} passed.`);
    console.log('========================================================================');

    if (passed !== total) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error('❌ Test suite error:', err.response?.data || err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runMultiAdminTests();
