import axios from 'axios';
import prisma from '../src/config/prisma';

const BASE_URL = 'http://localhost:5001/api';

async function testInvitationsAndRBAC() {
  console.log('🧪 Starting Phase 5 RBAC & Invitation Passkey Test Suite...\n');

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
    // 0. Setup: Obtain Admin Token & Resident Token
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
    const flatA202 = await prisma.flat.findFirst({
      where: { buildingId: buildingA!.id, flatNumber: 'A-202' },
    });

    // 1. RBAC Test: Resident attempting to call Admin Invitation API
    console.log('1. Testing RBAC: Resident calling Admin-only POST /api/invitations...');
    try {
      await axios.post(
        `${BASE_URL}/invitations`,
        {
          buildingId: buildingA!.id,
          role: 'RESIDENT',
          flatId: flatA202!.id,
        },
        { headers: { Authorization: `Bearer ${residentToken}` } }
      );
      assert(false, 'Resident should NOT be able to call POST /api/invitations');
    } catch (err: any) {
      assert(err.response?.status === 403, 'Resident correctly blocked with 403 Forbidden');
    }

    // 2. Unauthenticated user calling POST /api/invitations
    console.log('\n2. Testing unauthenticated call to POST /api/invitations...');
    try {
      await axios.post(`${BASE_URL}/invitations`, {
        buildingId: buildingA!.id,
        role: 'RESIDENT',
        flatId: flatA202!.id,
      });
      assert(false, 'Unauthenticated request should fail');
    } catch (err: any) {
      assert(err.response?.status === 401, 'Unauthenticated request correctly blocked with 401');
    }

    // 3. Admin creates Resident Invitation Passkey for Flat A-202
    console.log('\n3. Testing Admin generating Resident Invitation Passkey...');
    const createInvRes = await axios.post(
      `${BASE_URL}/invitations`,
      {
        buildingId: buildingA!.id,
        role: 'RESIDENT',
        flatId: flatA202!.id,
        expiresInDays: 7,
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      createInvRes.status === 201 &&
        createInvRes.data.data.token.startsWith('BLD-A-') &&
        createInvRes.data.data.status === 'PENDING',
      'Admin generates unique passkey token prefixed with building code'
    );
    const passkey = createInvRes.data.data.token;

    // 4. Public Passkey Verification (Auto-detecting building & flat)
    console.log('\n4. Testing Public Passkey Verification...');
    const verifyRes = await axios.get(`${BASE_URL}/invitations/verify/${passkey}`);
    assert(
      verifyRes.status === 200 &&
        verifyRes.data.data.role === 'RESIDENT' &&
        verifyRes.data.data.building.code === 'BLD-A' &&
        verifyRes.data.data.flat.flatNumber === 'A-202',
      'Passkey auto-resolves Building BLD-A and Flat A-202 without user manual input'
    );

    // 5. Accept Invitation and Register Account
    console.log('\n5. Testing Account Registration via Passkey Acceptance...');
    const newResidentEmail = `newresident_${Date.now()}@apartai.com`;
    const acceptRes = await axios.post(`${BASE_URL}/invitations/accept`, {
      token: passkey,
      name: 'Aditya Sen',
      email: newResidentEmail,
      password: 'User@123456',
      phone: '+91 9900011223',
    });
    assert(
      acceptRes.status === 201 &&
        acceptRes.data.data.token &&
        acceptRes.data.data.user.role === 'RESIDENT' &&
        acceptRes.data.data.user.flat.flatNumber === 'A-202',
      'Invitation accepted: User created and bound to Flat A-202 with JWT generated'
    );

    // 6. Prevent Single-Use Passkey Re-use
    console.log('\n6. Testing Single-Use Passkey Re-use Prevention...');
    try {
      await axios.post(`${BASE_URL}/invitations/accept`, {
        token: passkey,
        name: 'Imposter User',
        email: `imposter_${Date.now()}@apartai.com`,
        password: 'User@123456',
      });
      assert(false, 'Used passkey should NOT be accepted a second time');
    } catch (err: any) {
      assert(
        err.response?.status === 400 && err.response?.data?.message?.includes('already been used'),
        'Used passkey rejected with "already been used" error'
      );
    }

    // 7. Admin Lists Invitations
    console.log('\n7. Testing Admin listing invitations...');
    const listRes = await axios.get(`${BASE_URL}/invitations?buildingId=${buildingA!.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      listRes.status === 200 && Array.isArray(listRes.data.data) && listRes.data.data.length > 0,
      'Admin successfully retrieves invitation records filtered by building'
    );

    // 8. Admin Revoke Invitation Test
    console.log('\n8. Testing Admin Invitation Revocation...');
    const staffInvRes = await axios.post(
      `${BASE_URL}/invitations`,
      {
        buildingId: buildingA!.id,
        role: 'STAFF',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const staffInvId = staffInvRes.data.data.id;
    const staffToken = staffInvRes.data.data.token;

    const revokeRes = await axios.patch(
      `${BASE_URL}/invitations/${staffInvId}/revoke`,
      {},
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      revokeRes.status === 200 && revokeRes.data.data.status === 'REVOKED',
      'Admin successfully revokes pending invitation'
    );

    // 9. Verifying Revoked Passkey
    console.log('\n9. Testing verification of revoked passkey...');
    try {
      await axios.get(`${BASE_URL}/invitations/verify/${staffToken}`);
      assert(false, 'Revoked passkey verification should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 400 && err.response?.data?.message?.includes('revoked'),
        'Revoked passkey correctly blocked with revoked status message'
      );
    }

    // 10. Audit Log entries verification
    console.log('\n10. Verifying AuditLog entries in PostgreSQL...');
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        action: { in: ['CREATE_INVITATION', 'ACCEPT_INVITATION', 'REVOKE_INVITATION'] },
      },
      take: 5,
    });
    assert(
      auditLogs.length >= 3,
      `Audit logs recorded in database for invitation lifecycle (Found ${auditLogs.length} entries)`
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

testInvitationsAndRBAC();
