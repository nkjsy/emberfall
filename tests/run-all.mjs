// Run every test-*.mjs in this directory and print a totals summary.
// Usage: node tests/run-all.mjs   (Node 22+, no dependencies)
// Each suite prints its own PASS/FAIL lines; this runner only aggregates.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const suites = readdirSync(dir).filter((f) => /^test-.*\.mjs$/.test(f)).sort();
let totalPass = 0, totalFail = 0, failedSuites = [];
for (const suite of suites) {
  const r = spawnSync(process.execPath, [join(dir, suite)], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = (out.match(/^PASS /gm) || []).length;
  const fail = (out.match(/^FAIL /gm) || []).length;
  totalPass += pass; totalFail += fail;
  const status = r.status === 0 && fail === 0 ? 'OK' : 'FAILED';
  if (status === 'FAILED') failedSuites.push(suite);
  console.log(`${status} ${suite}: PASS=${pass} FAIL=${fail}`);
}
console.log(`TOTAL: PASS=${totalPass} FAIL=${totalFail}`);
if (failedSuites.length) { console.log(`Failed suites: ${failedSuites.join(', ')}`); process.exit(1); }
