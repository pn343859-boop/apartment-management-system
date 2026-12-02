/**
 * Comprehensive 12-Suite Regression Runner for ApartAI Platform
 * Executes all integration test suites sequentially:
 *  1. test-auth.ts
 *  2. test-invitations-rbac.ts
 *  3. test-buildings-flats.ts
 *  4. test-admin-dashboard.ts
 *  5. test-resident-system.ts
 *  6. test-staff-system.ts
 *  7. test-security-system.ts
 *  8. test-attendance-leave.ts
 *  9. test-charges-payments.ts
 * 10. test-salary-payroll.ts
 * 11. test-complaints-system.ts
 * 12. test-notices-system.ts
 */

import { spawnSync } from 'child_process';
import path from 'path';

interface SuiteResult {
  name: string;
  file: string;
  success: boolean;
  exitCode: number;
  output: string;
  durationMs: number;
}

const suites = [
  { name: 'Phase 1-3: Authentication & Security', file: 'test-auth.ts' },
  { name: 'Phase 4: RBAC & Invitations', file: 'test-invitations-rbac.ts' },
  { name: 'Phase 5: Buildings & Flats Structure', file: 'test-buildings-flats.ts' },
  { name: 'Phase 6: Admin Dashboard Core & Analytics', file: 'test-admin-dashboard.ts' },
  { name: 'Phase 7-8: Resident Portal & Deliveries', file: 'test-resident-system.ts' },
  { name: 'Phase 9-10: Staff Portal & Work Orders', file: 'test-staff-system.ts' },
  { name: 'Phase 11: Security Gatekeeper Operations', file: 'test-security-system.ts' },
  { name: 'Phase 12: Staff Attendance & Leave Management', file: 'test-attendance-leave.ts' },
  { name: 'Phase 13: Maintenance Charges, Billing & Payments', file: 'test-charges-payments.ts' },
  { name: 'Phase 14: Staff Payroll & Salary Management', file: 'test-salary-payroll.ts' },
  { name: 'Phase 14.5: Helpdesk & Issue Resolution System', file: 'test-complaints-system.ts' },
  { name: 'Phase 15: Notice Board & Emergency Broadcasts', file: 'test-notices-system.ts' },
  { name: 'Phase 16: Facility & Amenity Booking System', file: 'test-bookings-system.ts' },
  { name: 'Phase 17: REAL Gemini AI Integration & Tool-Calling', file: 'test-ai-system.ts' },
  { name: 'Phase 18: Frontend Integration & Modern SaaS UI', file: 'test-frontend-integration.ts' },
  { name: 'Phase 19: End-to-End System Validation', file: 'test-e2e-lifecycle.ts' },
  { name: 'Phase 20: Platform Health, Security & Deployment Readiness', file: 'test-health-readiness.ts' },
];

async function runAll() {
  console.log('========================================================================');
  console.log('   APARTAI 17-SUITE FULL PLATFORM REGRESSION TEST RUNNER');
  console.log('========================================================================\n');

  const results: SuiteResult[] = [];
  const startTime = Date.now();

  for (let i = 0; i < suites.length; i++) {
    const suite = suites[i];
    console.log(`[${i + 1}/${suites.length}] Running: ${suite.name} (${suite.file})...`);
    const suiteStart = Date.now();

    const scriptRelPath = `scripts/${suite.file}`;
    const proc = spawnSync('npx.cmd', ['tsx', scriptRelPath], {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      shell: true,
      env: { ...process.env, FORCE_COLOR: '0' },
      maxBuffer: 10 * 1024 * 1024,
    });

    const durationMs = Date.now() - suiteStart;
    const success = proc.status === 0;

    results.push({
      name: suite.name,
      file: suite.file,
      success,
      exitCode: proc.status ?? -1,
      output: (proc.stdout || '') + (proc.stderr || ''),
      durationMs,
    });

    if (success) {
      console.log(`   --> PASS (${(durationMs / 1000).toFixed(1)}s)\n`);
    } else {
      console.log(`   --> FAIL (Exit code ${proc.status}, ${(durationMs / 1000).toFixed(1)}s)\n`);
      console.log(proc.stderr || proc.stdout);
    }
  }

  const totalDuration = ((Date.now() - startTime) / 1000).toFixed(1);
  const passedSuites = results.filter((r) => r.success).length;

  console.log('\n========================================================================');
  console.log('   REGRESSION EXECUTION SUMMARY');
  console.log('========================================================================');
  results.forEach((r, idx) => {
    const status = r.success ? 'PASS' : 'FAIL';
    console.log(`[${status}] #${idx + 1} ${r.name.padEnd(52)} (${(r.durationMs / 1000).toFixed(1)}s)`);
  });

  console.log('------------------------------------------------------------------------');
  console.log(`Total Suites:  ${suites.length}`);
  console.log(`Suites Passed: ${passedSuites} / ${suites.length} (${((passedSuites / suites.length) * 100).toFixed(0)}%)`);
  console.log(`Total Time:    ${totalDuration}s`);
  console.log('========================================================================\n');

  if (passedSuites !== suites.length) {
    console.error('One or more test suites failed regression verification.');
    process.exit(1);
  } else {
    console.log(`ALL ${suites.length} TEST SUITES PASSED WITH ZERO REGRESSIONS!`);
    process.exit(0);
  }
}

runAll().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
