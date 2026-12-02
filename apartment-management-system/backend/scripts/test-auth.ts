import axios from 'axios';
import prisma from '../src/config/prisma';

const BASE_URL = 'http://localhost:5001/api';

async function testAuth() {
  console.log('🧪 Starting Phase 4 Authentication & JWT Test Suite...\n');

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
    // 1. Admin Login with valid credentials
    console.log('1. Testing Admin Login...');
    const adminRes = await axios.post(`${BASE_URL}/auth/admin/login`, {
      email: 'admin@apartai.com',
      password: 'Admin@123456',
    });
    assert(
      adminRes.status === 200 && adminRes.data.data.token && adminRes.data.data.user.role === 'ADMIN',
      'Admin Login succeeds and returns JWT + role ADMIN'
    );
    const adminToken = adminRes.data.data.token;

    // 2. Admin Login with invalid password
    console.log('\n2. Testing Admin Login with invalid password...');
    try {
      await axios.post(`${BASE_URL}/auth/admin/login`, {
        email: 'admin@apartai.com',
        password: 'WrongPassword!',
      });
      assert(false, 'Admin Login with wrong password should fail');
    } catch (err: any) {
      assert(err.response?.status === 401, 'Admin Login with wrong password correctly rejected (401)');
    }

    // 3. Non-admin attempting Admin Login
    console.log('\n3. Testing Resident attempting Admin Login...');
    try {
      await axios.post(`${BASE_URL}/auth/admin/login`, {
        email: 'resident@apartai.com',
        password: 'User@123456',
      });
      assert(false, 'Resident attempting admin login should fail');
    } catch (err: any) {
      assert(
        err.response?.status === 401 && err.response?.data?.message?.includes('administrator privileges'),
        'Resident attempting admin login rejected with access denied message'
      );
    }

    // 4. Resident Login via Unified User Login
    console.log('\n4. Testing Resident Login on Unified User Portal...');
    const residentRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'resident@apartai.com',
      password: 'User@123456',
    });
    assert(
      residentRes.status === 200 &&
        residentRes.data.data.user.role === 'RESIDENT' &&
        residentRes.data.data.user.flat?.flatNumber === 'A-101' &&
        residentRes.data.data.user.building?.code === 'BLD-A',
      'Resident Login automatically resolves role RESIDENT, Building BLD-A, and Flat A-101'
    );
    const residentToken = residentRes.data.data.token;

    // 5. Staff Login via Unified User Login
    console.log('\n5. Testing Staff Login...');
    const staffRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'staff@apartai.com',
      password: 'User@123456',
    });
    assert(
      staffRes.status === 200 && staffRes.data.data.user.role === 'STAFF',
      'Staff Login automatically resolves role STAFF'
    );

    // 6. Security Login via Unified User Login
    console.log('\n6. Testing Security Login...');
    const secRes = await axios.post(`${BASE_URL}/auth/user/login`, {
      email: 'security@apartai.com',
      password: 'User@123456',
    });
    assert(
      secRes.status === 200 &&
        secRes.data.data.user.role === 'SECURITY' &&
        secRes.data.data.user.profile?.badgeNumber === 'SEC-A-01',
      'Security Login automatically resolves role SECURITY and Badge SEC-A-01'
    );

    // 7. Admin attempting to login on User portal
    console.log('\n7. Testing Admin attempting User portal login...');
    try {
      await axios.post(`${BASE_URL}/auth/user/login`, {
        email: 'admin@apartai.com',
        password: 'Admin@123456',
      });
      assert(false, 'Admin should not log in via user portal');
    } catch (err: any) {
      assert(
        err.response?.status === 401 && err.response?.data?.message?.includes('Admin Portal'),
        'Admin redirected to use dedicated Admin Portal'
      );
    }

    // 8. Protected route GET /api/auth/me with Admin Token
    console.log('\n8. Testing GET /api/auth/me with Admin Bearer token...');
    const meAdmin = await axios.get(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      meAdmin.status === 200 && meAdmin.data.data.role === 'ADMIN',
      'GET /api/auth/me with Admin token retrieves authenticated admin profile'
    );

    // 9. Protected route GET /api/auth/me with Resident Token
    console.log('\n9. Testing GET /api/auth/me with Resident Bearer token...');
    const meResident = await axios.get(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${residentToken}` },
    });
    assert(
      meResident.status === 200 &&
        meResident.data.data.role === 'RESIDENT' &&
        meResident.data.data.flat?.flatNumber === 'A-101',
      'GET /api/auth/me with Resident token retrieves resident and unit details'
    );

    // 10. Access protected route without token
    console.log('\n10. Testing GET /api/auth/me without token...');
    try {
      await axios.get(`${BASE_URL}/auth/me`);
      assert(false, 'Protected route should fail without token');
    } catch (err: any) {
      assert(err.response?.status === 401, 'Protected route correctly returns 401 Unauthorized');
    }

    // 11. Audit Log Verification in PostgreSQL
    console.log('\n11. Verifying AuditLog entries in PostgreSQL...');
    const logs = await prisma.auditLog.findMany({
      where: {
        action: { in: ['ADMIN_LOGIN', 'USER_LOGIN'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    assert(logs.length >= 2, `Audit logs recorded in database (Found ${logs.length} login log entries)`);

    console.log(`\n===============================================`);
    console.log(`🎉 Test Results: ${passed} / ${total} tests passed.`);
    console.log(`===============================================`);
  } catch (err: any) {
    console.error('Unexpected test error:', err.response?.data || err.message);
  } finally {
    await prisma.$disconnect();
  }
}

testAuth();
