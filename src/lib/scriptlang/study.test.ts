// study — unit tests: episode pairing (non-overlap + horizon window), Wilson
// interval, half-split stability, month bucketing, narration.

import { describe, it, expect } from 'vitest';
import { evaluateStudy, wilson95, studyNarration } from './study';
import type { ScriptBar } from './types';

function bars(n: number): ScriptBar[] {
  const out: ScriptBar[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      ts: Date.UTC(2026, 0, 1) + i * 3_600_000,
      o: 100, h: 101, l: 99, c: 100 + Math.sin(i / 5), v: 10, tb: 5,
    });
  }
  return out;
}

const all = (n: number, v: boolean) => new Array(n).fill(v);

describe('wilson95', () => {
  it('degenerates safely at n=0 and brackets the point estimate', () => {
    expect(wilson95(0, 0)).toEqual({ low: 0, high: 100 });
    const r = wilson95(60, 100);
    expect(r.low).toBeLessThan(60);
    expect(r.high).toBeGreaterThan(60);
    expect(r.high - r.low).toBeLessThan(20);
    // tighter with more samples
    const wide = wilson95(6, 10);
    expect(wide.high - wide.low).toBeGreaterThan(r.high - r.low);
  });
  it('stays inside 0-100', () => {
    // Wilson for 0 hits is [0, high] — NOT the full range (correct statistics)
    expect(wilson95(0, 3).low).toBeLessThanOrEqual(1e-9);
    expect(wilson95(0, 3).high).toBeLessThanOrEqual(100);
    expect(wilson95(10, 10).high).toBeLessThanOrEqual(100);
    expect(wilson95(0, 10).low).toBeGreaterThanOrEqual(0);
  });
});

describe('evaluateStudy', () => {
  it('counts non-overlapping episodes and finds hits inside the horizon', () => {
    // events at 0, 1, 10, 30; horizon 5 → episode at 0 merges the event at 1;
    // event at 10 is outside 0+5 → new episode; 30 → new
    const events = all(40, false);
    [0, 1, 10, 30].forEach((i) => (events[i] = true));
    // hits: at 3 (resolves episode@0), at 20 (NOT inside 10+5 → episode@10 loses), none for 30
    const hits = all(40, false);
    [3, 20].forEach((i) => (hits[i] = true));
    const s = evaluateStudy(events, hits, 5, bars(40));
    expect(s.n).toBe(3);
    expect(s.hits).toBe(1);
    expect(s.rate).toBeCloseTo(100 / 3, 5);
  });

  it('a hit BEFORE any event never counts', () => {
    const events = all(10, false);
    events[5] = true;
    const hits = all(10, false);
    hits[2] = true; // before the event
    const s = evaluateStudy(events, hits, 3, bars(10));
    expect(s.n).toBe(1);
    expect(s.hits).toBe(0);
  });

  it('stability splits episodes into older/newer halves', () => {
    // 10 episodes; older half (first 5) wins 2, newer half wins 1 → 40% → 20%
    const events = all(200, false);
    for (let k = 0; k < 10; k++) events[k * 20] = true;
    const hits = all(200, false);
    hits[41] = true; // episode @40 (older half)
    hits[61] = true; // episode @60 (older half)
    hits[101] = true; // episode @100 (newer half)
    const s = evaluateStudy(events, hits, 5, bars(200));
    expect(s.n).toBe(10);
    expect(s.olderHalf.n).toBe(5);
    expect(s.newerHalf.n).toBe(5);
    expect(s.olderHalf.rate).toBeCloseTo(40, 5);
    expect(s.newerHalf.rate).toBeCloseTo(20, 5);
    expect(s.drift).toBeCloseTo(-20, 5);
  });

  it('buckets the breakdown by month', () => {
    // 1-hour bars: 40 days ≈ across 2 months
    const N = 40 * 24;
    const events = all(N, false);
    const hits = all(N, false);
    for (let k = 0; k < 40; k++) {
      events[k * 24] = true;
      if (k % 2 === 0) hits[k * 24 + 2] = true;
    }
    const s = evaluateStudy(events, hits, 5, bars(N));
    expect(s.n).toBe(40);
    expect(s.byMonth.length).toBe(2);
    expect(s.byMonth.reduce((t, b) => t + b.n, 0)).toBe(40);
    expect(s.rate).toBeCloseTo(50, 5);
  });

  it('empty study is degenerate-safe', () => {
    const s = evaluateStudy(all(10, false), all(10, false), 5, bars(10));
    expect(s.n).toBe(0);
    expect(s.rate).toBe(0);
    expect(s.from).toBeNull();
    expect(s.byMonth).toEqual([]);
  });
});

describe('studyNarration', () => {
  it('renders the video-style card text', () => {
    const s = evaluateStudy([true, false, false, true], [false, true, false, false], 2, bars(4));
    const txt = studyNarration('ORB follow-through', s, 'BTC', '15m');
    expect(txt).toContain('STUDY · ORB follow-through — BTC 15m');
    expect(txt).toContain('episodes');
    expect(txt).toContain('STABILITY:');
    expect(txt).toContain('Historical frequency, not a prediction.');
  });
});
