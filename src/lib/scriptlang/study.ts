// ─────────────────────────────────────────────────────────────────────────────
// VolScript — probability studies. The "report" half of the Quant desk (the
// reference platform's probability reports): a market question becomes a
// measurable study — an EVENT series ("the setup happened") and a HIT series
// ("the outcome was confirmed"), evaluated bar-by-bar over the live dataset.
//
// The study engine pairs each event with the following horizonBars bars:
// non-overlapping episodes (events inside an open episode merge into it), a
// hit anywhere inside the window resolves the episode as a win. Output is the
// full video-style report card: occurrences, hit rate, Wilson 95% interval,
// older-half vs newer-half STABILITY (drift detection), a per-month
// breakdown, and the "historical frequency, not a prediction" disclaimer.
//
// Pure + deterministic; unit-tested directly.
// ─────────────────────────────────────────────────────────────────────────────

import type { ScriptBar } from './types';

export interface StudyStats {
  /** number of non-overlapping episodes */
  n: number;
  hits: number;
  /** hit rate, 0-100 */
  rate: number;
  /** Wilson score interval, 0-100 */
  ciLow: number;
  ciHigh: number;
  olderHalf: { n: number; hits: number; rate: number };
  newerHalf: { n: number; hits: number; rate: number };
  /** newer-half rate minus older-half rate, percentage points */
  drift: number;
  /** per-month breakdown (label, episodes, hits, rate) */
  byMonth: Array<{ label: string; n: number; hits: number; rate: number }>;
  /** first/last episode bar timestamps (ms) */
  from: number | null;
  to: number | null;
}

/** Wilson score interval for a binomial proportion (95%). */
export function wilson95(hits: number, n: number): { low: number; high: number } {
  if (n === 0) return { low: 0, high: 100 };
  const z = 1.959963984540054; // two-sided 95%
  const p = hits / n;
  const denom = 1 + (z * z) / n;
  const center = p + (z * z) / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return {
    low: Math.max(0, ((center - margin) / denom) * 100),
    high: Math.min(100, ((center + margin) / denom) * 100),
  };
}

function half(n: number, hits: number): { n: number; hits: number; rate: number } {
  return { n, hits, rate: n ? (hits / n) * 100 : 0 };
}

/**
 * Evaluate a study from the event/hit boolean series.
 * Events inside an open episode's horizon are merged (non-overlapping count).
 */
export function evaluateStudy(
  events: boolean[],
  hits: boolean[],
  horizonBars: number,
  bars: ScriptBar[],
): StudyStats {
  const n = Math.min(events.length, hits.length, bars.length);
  const H = Math.max(1, Math.round(horizonBars));
  const episodeIdx: number[] = [];
  const episodeWin: boolean[] = [];
  let openUntil = -1;

  for (let i = 0; i < n; i++) {
    if (!events[i]) continue;
    if (i <= openUntil) continue; // merged into the open episode
    // resolve this episode: any hit in (i, i+H]
    let won = false;
    for (let j = i + 1; j <= Math.min(i + H, n - 1); j++) {
      if (hits[j]) {
        won = true;
        break;
      }
    }
    episodeIdx.push(i);
    episodeWin.push(won);
    openUntil = i + H;
  }

  const total = episodeIdx.length;
  const totalHits = episodeWin.filter(Boolean).length;
  const ci = wilson95(totalHits, total);

  // stability: older half vs newer half of the episodes
  const mid = Math.floor(total / 2);
  const older = half(mid, episodeWin.slice(0, mid).filter(Boolean).length);
  const newer = half(total - mid, episodeWin.slice(mid).filter(Boolean).length);

  // per-month breakdown over episode start bars
  const byMonth: Array<{ label: string; n: number; hits: number; rate: number }> = [];
  const buckets = new Map<string, { n: number; hits: number }>();
  for (let k = 0; k < total; k++) {
    const ts = bars[episodeIdx[k]]?.ts;
    if (ts === undefined) continue;
    const d = new Date(ts);
    const label = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const b = buckets.get(label) ?? { n: 0, hits: 0 };
    b.n += 1;
    if (episodeWin[k]) b.hits += 1;
    buckets.set(label, b);
  }
  for (const [label, b] of [...buckets.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    byMonth.push({ label, n: b.n, hits: b.hits, rate: b.n ? (b.hits / b.n) * 100 : 0 });
  }

  return {
    n: total,
    hits: totalHits,
    rate: total ? (totalHits / total) * 100 : 0,
    ciLow: ci.low,
    ciHigh: ci.high,
    olderHalf: older,
    newerHalf: newer,
    drift: newer.rate - older.rate,
    byMonth,
    from: total ? bars[episodeIdx[0]].ts : null,
    to: total ? bars[episodeIdx[total - 1]].ts : null,
  };
}

/** Render the study card body text (chat narration + card both use it). */
export function studyNarration(title: string, s: StudyStats, symbol: string, tf: string): string {
  const range =
    s.from && s.to
      ? `${new Date(s.from).toISOString().slice(0, 10)} – ${new Date(s.to).toISOString().slice(0, 10)}`
      : 'no occurrences';
  const drift =
    Math.abs(s.drift) < 8
      ? 'no clear drift'
      : `drifting ${s.drift > 0 ? 'up' : 'down'} ${Math.abs(s.drift).toFixed(0)} points`;
  return [
    `STUDY · ${title} — ${symbol} ${tf} · ${range} · ${s.n} episodes`,
    `Hit rate ${s.rate.toFixed(1)}% (95% range ${s.ciLow.toFixed(0)}–${s.ciHigh.toFixed(0)}%) · ${s.hits}/${s.n}`,
    `STABILITY: older half ${s.olderHalf.rate.toFixed(0)}% → newer half ${s.newerHalf.rate.toFixed(0)}% · ${drift}`,
    `Historical frequency, not a prediction.`,
  ].join('\n');
}
