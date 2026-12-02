import axios from 'axios';

const BASE_URL = 'http://localhost:5001';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✅ ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function runHealthReadinessTests() {
  console.log('\n============================================================');
  console.log('🩺 APARTAI SUITE #17: PRODUCTION HEALTH & DEPLOYMENT READINESS');
  console.log('============================================================\n');

  // 1. Primary /api/health Endpoint
  console.log('--- 1. Telemetry & Health Probe (/api/health) ---');
  try {
    const res = await axios.get(`${BASE_URL}/api/health`);
    assert(res.status === 200, 'GET /api/health returns HTTP 200 OK');
    assert(res.data.status === 'healthy', 'Health status reports "healthy"');
    assert(res.data.database && res.data.database.status === 'connected', 'PostgreSQL database status reports "connected"');
    assert(typeof res.data.database.latencyMs === 'number' && res.data.database.latencyMs >= 0, `Database latency is measured (${res.data.database.latencyMs}ms)`);
    assert(res.data.version === '1.0.0', 'Platform version reports 1.0.0');
    assert(typeof res.data.uptime === 'string', `Uptime is reported (${res.data.uptime})`);
    assert(typeof res.data.uptimeFormatted === 'string', `Formatted uptime is human-readable (${res.data.uptimeFormatted})`);
    assert(res.data.system && res.data.system.memory && res.data.system.memory.heapUsedMb > 0, `Memory metrics reported (Heap Used: ${res.data.system.memory.heapUsedMb} MB)`);
    assert(res.data.system.nodeVersion.startsWith('v'), `Node version reported (${res.data.system.nodeVersion})`);
    assert(res.data.services && res.data.services.geminiAi !== undefined, 'Gemini AI service status reported in telemetry');
  } catch (err: any) {
    assert(false, `GET /api/health failed: ${err.message}`);
  }

  // 2. Root Reverse Proxy /health Alias Endpoint
  console.log('\n--- 2. Reverse Proxy Health Probe (/health) ---');
  try {
    const res = await axios.get(`${BASE_URL}/health`);
    assert(res.status === 200, 'GET /health alias returns HTTP 200 OK');
    assert(res.data.status === 'healthy', 'GET /health returns matching healthy status');
  } catch (err: any) {
    assert(false, `GET /health failed: ${err.message}`);
  }

  // 3. Security Headers (Helmet Verification)
  console.log('\n--- 3. HTTP Security Headers Audit ---');
  try {
    const res = await axios.get(`${BASE_URL}/api/health`);
    const headers = res.headers;
    assert(headers['x-content-type-options'] === 'nosniff', 'X-Content-Type-Options is set to "nosniff"');
    assert(headers['x-frame-options'] === 'SAMEORIGIN' || !!headers['x-frame-options'], 'X-Frame-Options is configured');
    assert(headers['x-dns-prefetch-control'] === 'off', 'X-DNS-Prefetch-Control is set to "off"');
    assert(!headers['x-powered-by'], 'X-Powered-By header is suppressed (prevents fingerprinting)');
  } catch (err: any) {
    assert(false, `Security headers check failed: ${err.message}`);
  }

  // 4. Clean 404 JSON Handling
  console.log('\n--- 4. Unmapped Route 404 Error Handling ---');
  try {
    await axios.get(`${BASE_URL}/api/unmapped-non-existent-route-xyz`);
    assert(false, 'Unmapped route should return HTTP 404');
  } catch (err: any) {
    if (err.response) {
      assert(err.response.status === 404, 'Unmapped route returns HTTP 404 Not Found');
      assert(err.response.data && err.response.data.success === false, '404 handler returns structured JSON with success: false');
    } else {
      assert(false, `404 test error: ${err.message}`);
    }
  }

  // 5. Malformed Request Payload Handling
  console.log('\n--- 5. Malformed Request Resiliency ---');
  try {
    await axios.post(`${BASE_URL}/api/auth/login`, 'not-json-data', {
      headers: { 'Content-Type': 'application/json' },
    });
    assert(false, 'Malformed JSON payload should be rejected');
  } catch (err: any) {
    if (err.response) {
      assert(err.response.status === 400, 'Malformed JSON returns HTTP 400 Bad Request');
    } else {
      assert(false, `Malformed payload test error: ${err.message}`);
    }
  }

  // 6. CORS Policy Verification
  console.log('\n--- 6. CORS Policy Filtering ---');
  try {
    const res = await axios.get(`${BASE_URL}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert(
      res.headers['access-control-allow-origin'] === 'http://localhost:5173',
      'CORS permits authorized frontend origin http://localhost:5173'
    );
  } catch (err: any) {
    assert(false, `CORS test failed: ${err.message}`);
  }

  console.log('\n============================================================');
  console.log(`🏁 Phase 20 Health & Readiness Suite Completed: ${passed} passed, ${failed} failed`);
  console.log('============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runHealthReadinessTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
