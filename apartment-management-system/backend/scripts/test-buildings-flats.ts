import axios from 'axios';
import prisma from '../src/config/prisma';

const BASE_URL = 'http://localhost:5001/api';

async function testBuildingsAndFlats() {
  console.log('🧪 Starting Phase 6 Buildings & Flats Test Suite...\n');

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
    // 0. Setup: Obtain Admin Token & Resident Token (Resident belongs to Tower A)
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

    // 1. Admin creates a new Building (Tower C)
    console.log('1. Testing Admin creating new Building (Tower C)...');
    const buildingCCode = `BLD-C-${Date.now().toString().slice(-3)}`;
    const createBldgRes = await axios.post(
      `${BASE_URL}/buildings`,
      {
        name: 'Palm Grove Tower C',
        code: buildingCCode,
        address: '104 Silicon Boulevard, Outer Ring Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560103',
        totalFloors: 12,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      createBldgRes.status === 201 && createBldgRes.data.data.code === buildingCCode,
      `Admin creates Building ${buildingCCode} successfully`
    );
    const buildingCId = createBldgRes.data.data.id;

    // 2. Admin creates a Flat in Tower C
    console.log('\n2. Testing Admin creating Flat C-101 in Tower C...');
    const createFlatRes = await axios.post(
      `${BASE_URL}/flats`,
      {
        buildingId: buildingCId,
        flatNumber: 'C-101',
        floor: 1,
        bhkType: '2BHK',
        areaSqFt: 1200,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      createFlatRes.status === 201 && createFlatRes.data.data.flatNumber === 'C-101',
      'Admin creates Flat C-101 in Tower C'
    );
    const flatC101Id = createFlatRes.data.data.id;

    // 3. Admin updates Building details
    console.log('\n3. Testing Admin updating Building details...');
    const updateBldgRes = await axios.put(
      `${BASE_URL}/buildings/${buildingCId}`,
      {
        totalFloors: 14,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      updateBldgRes.status === 200 && updateBldgRes.data.data.totalFloors === 14,
      'Admin updates Tower C totalFloors to 14'
    );

    // 4. Duplicate flatNumber within same building rejected
    console.log('\n4. Testing duplicate flatNumber creation rejection in same building...');
    try {
      await axios.post(
        `${BASE_URL}/flats`,
        {
          buildingId: buildingCId,
          flatNumber: 'C-101',
          floor: 1,
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      assert(false, 'Duplicate flatNumber in same building should be rejected');
    } catch (err: any) {
      assert(
        err.response?.status === 400 && err.response?.data?.message?.includes('already exists'),
        'Duplicate flatNumber in same building correctly rejected'
      );
    }

    // 5. Admin lists all buildings (should contain A, B, and C)
    console.log('\n5. Testing Admin listing all buildings...');
    const adminBldgsRes = await axios.get(`${BASE_URL}/buildings`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      adminBldgsRes.status === 200 && adminBldgsRes.data.data.length >= 3,
      `Admin receives all managed buildings (Found ${adminBldgsRes.data.data.length})`
    );

    // 6. Resident lists buildings (should receive ONLY Tower A)
    console.log('\n6. Testing Resident listing buildings (Multi-building isolation)...');
    const residentBldgsRes = await axios.get(`${BASE_URL}/buildings`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      residentBldgsRes.status === 200 &&
        residentBldgsRes.data.data.length === 1 &&
        residentBldgsRes.data.data[0].code === 'BLD-A',
      'Resident receives ONLY their assigned building (Tower A)'
    );

    // 7. Cross-Building Security: Resident in Tower A attempts to list flats in Tower B
    console.log('\n7. Testing Cross-Building isolation: Resident querying flats in Tower B...');
    try {
      await axios.get(`${BASE_URL}/flats/building/${buildingB!.id}`, {
        headers: { Authorization: `Bearer ${residentToken}` },
      });
      assert(false, 'Resident should NOT access Tower B flats');
    } catch (err: any) {
      assert(
        err.response?.status === 403 && err.response?.data?.message?.includes('Cross-building'),
        'Cross-building flat query strictly blocked with 403 Forbidden'
      );
    }

    // 8. Resident querying flats in their own building (Tower A)
    console.log('\n8. Testing Resident querying flats in assigned Tower A...');
    const residentFlatsRes = await axios.get(`${BASE_URL}/flats/building/${buildingA!.id}`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      residentFlatsRes.status === 200 &&
        residentFlatsRes.data.data.length >= 4 &&
        residentFlatsRes.data.data.some((f: any) => f.flatNumber === 'A-101' && f.isOccupied === true),
      'Resident lists Tower A flats with occupancy status'
    );

    // 9. Cross-Building Security: Resident in Tower A attempts to view details of flat in Tower C
    console.log('\n9. Testing Cross-Building isolation: Resident viewing Flat C-101...');
    try {
      await axios.get(`${BASE_URL}/flats/${flatC101Id}`, {
        headers: { Authorization: `Bearer ${residentToken}` },
      });
      assert(false, 'Resident should NOT view details of Flat in Tower C');
    } catch (err: any) {
      assert(
        err.response?.status === 403 && err.response?.data?.message?.includes('Cross-building'),
        'Cross-building single flat view strictly blocked with 403 Forbidden'
      );
    }

    // 10. Audit Log verification in PostgreSQL
    console.log('\n10. Verifying AuditLog entries in PostgreSQL...');
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        action: { in: ['CREATE_BUILDING', 'UPDATE_BUILDING', 'CREATE_FLAT'] },
      },
      take: 5,
    });
    assert(
      auditLogs.length >= 3,
      `Audit logs recorded for building and flat operations (Found ${auditLogs.length} entries)`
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

testBuildingsAndFlats();
