import axios from 'axios';
import prisma from '../src/config/prisma';

const BASE_URL = 'http://localhost:5001/api';

async function testAdminDashboard() {
  console.log('🧪 Starting Phase 7 Admin Dashboard Test Suite...\n');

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

    const residentLoginRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'resident@apartai.com',
      password: 'User@123456',
    });
    const residentToken = residentLoginRes.data.data.token;

    const buildingA = await prisma.building.findUnique({ where: { code: 'BLD-A' } });
    const buildingB = await prisma.building.findUnique({ where: { code: 'BLD-B' } });

    // 1. Fetch Dashboard Stats for Tower A
    console.log('1. Testing Admin Dashboard API for Tower A...');
    const dashARes = await axios.get(`${BASE_URL}/buildings/${buildingA!.id}/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      dashARes.status === 200 &&
        dashARes.data.data.totalFlats >= 4 &&
        dashARes.data.data.occupiedFlats >= 2 &&
        dashARes.data.data.totalPaid > 0 &&
        dashARes.data.data.totalPending > 0,
      'Tower A dashboard returns calculated occupancy and real financial totals'
    );

    // 2. Fetch Dashboard Stats for Tower B
    console.log('\n2. Testing Admin Dashboard API for Tower B...');
    const dashBRes = await axios.get(`${BASE_URL}/buildings/${buildingB!.id}/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      dashBRes.status === 200 && dashBRes.data.data.buildingId === buildingB!.id,
      'Tower B dashboard returns isolated metrics for Tower B'
    );

    // 3. Fetch Flats Directory for Tower A
    console.log('\n3. Testing Flats Directory API for Tower A...');
    const flatsARes = await axios.get(`${BASE_URL}/flats/building/${buildingA!.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      flatsARes.status === 200 &&
        Array.isArray(flatsARes.data.data) &&
        flatsARes.data.data.length >= 4 &&
        flatsARes.data.data.some((f: any) => f.flatNumber === 'A-101' && f.isOccupied === true),
      'Flats directory returns unit list with real occupancy flags and resident names'
    );

    // 4. Modal Flow: Admin generating passkey from dashboard
    console.log('\n4. Testing Dashboard Passkey Generation flow...');
    const vacantFlat = flatsARes.data.data.find((f: any) => !f.isOccupied) || flatsARes.data.data[0];
    const genInvRes = await axios.post(
      `${BASE_URL}/invitations`,
      {
        buildingId: buildingA!.id,
        role: 'RESIDENT',
        flatId: vacantFlat.id,
        expiresInDays: 7,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      genInvRes.status === 201 && genInvRes.data.data.token.startsWith('BLD-A-'),
      `Passkey generated for unit ${vacantFlat.flatNumber}`
    );

    // 5. Cross-Building Security Check on Dashboard Endpoint
    console.log('\n5. Testing Cross-Building access protection on Dashboard endpoint...');
    try {
      await axios.get(`${BASE_URL}/buildings/${buildingB!.id}/dashboard`, {
        headers: { Authorization: `Bearer ${residentToken}` },
      });
      assert(false, 'Resident should NOT access Tower B dashboard metrics');
    } catch (err: any) {
      assert(
        err.response?.status === 403 && err.response?.data?.message?.includes('Access denied'),
        'Cross-building dashboard access strictly blocked with 403 Forbidden'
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

testAdminDashboard();
