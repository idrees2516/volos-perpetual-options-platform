/**
 * Harvest 2.0 — dump PREPARED (migrate + exit-fix + normalize) code for every
 * candidate the catalog generator selects.
 * Output: tool-results/harvest2-prepared.json mapping file path → { code, … }
 */
import { prepareForEngine } from '../src/lib/pinewasm/migrate.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '/tmp/pinemin2';
const verify = JSON.parse(readFileSync('tool-results/harvest2-verify.json', 'utf8'));

// only candidates that verified ok (shippable strategies + ok indicators)
const okFiles = new Set(verify.results.filter((r) => r.ok || r.shippable).map((r) => r.file));

const out = {};
for (const f of okFiles) {
  try {
    const raw = readFileSync(join(ROOT, f), 'utf8');
    const prep = prepareForEngine(raw);
    out[f] = { title: verify.results.find((r) => r.file === f)?.title, code: prep.code, changes: prep.changes, fromVersion: prep.fromVersion };
  } catch {
    /* unreadable */
  }
}

writeFileSync('tool-results/harvest2-prepared.json', JSON.stringify(out));
console.log(`prepared ${Object.keys(out).length} scripts`);
