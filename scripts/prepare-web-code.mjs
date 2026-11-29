/**
 * Dump PREPARED (migrate + exit-fix + normalize) code for every candidate the
 * catalog generator selects. Output: tool-results/web-pine-prepared.json
 * mapping inventory file path → { code, changes }.
 */
import { prepareForEngine } from '../src/lib/pinewasm/migrate.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = '/tmp/pinemin';
const inv = JSON.parse(readFileSync('tool-results/web-pine-inventory.json', 'utf8'));
const finalRes = JSON.parse(readFileSync('tool-results/web-pine-final.json', 'utf8'));

// every candidate that compiled ok (shippable strategies + ok indicators) —
// the python generator picks from these by title
const okTitles = new Set(
  finalRes.results.filter((r) => r.ok).map((r) => `${r.kind}|${r.title}`),
);

const out = {};
for (const c of inv) {
  if (!okTitles.has(`${c.kind}|${c.title}`)) continue;
  try {
    const raw = readFileSync(join(ROOT, c.file), 'utf8');
    const prep = prepareForEngine(raw);
    out[c.file] = { title: c.title, kind: c.kind, code: prep.code, changes: prep.changes, fromVersion: prep.fromVersion };
  } catch {
    /* unreadable */
  }
}

writeFileSync('tool-results/web-pine-prepared.json', JSON.stringify(out));
console.log(`prepared ${Object.keys(out).length} scripts`);
