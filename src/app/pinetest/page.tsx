 'use client';
// TEMPORARY diagnostic page — isolated PineWASM browser test (no view, no chart).
import { useEffect, useState } from 'react';
import { runPine, pineEngineVersion } from '@/lib/pinewasm';
import { pineProbeBars } from '@/lib/pinewasm/library';

export default function PineTestPage() {
  const [log, setLog] = useState<string[]>([]);
  const add = (s: string) => setLog((l) => [...l.slice(-8), `${new Date().toISOString().slice(17, 23)} ${s}`]);

  useEffect(() => {
    add('mount');
    void pineEngineVersion().then((v) => add(`version: ${v}`)).catch((e) => add(`version ERR ${e}`));
    const t0 = Date.now();
    void runPine(
      `//@version=6
indicator("probe")
plot(ta.ema(close, 21), "EMA 21")
plot(ta.rsi(close, 14), "RSI")`,
      pineProbeBars(300),
    )
      .then((r) => add(`run ok=${r.ok} plots=${r.plots.length} ms=${Date.now() - t0} finite=${r.plots[0]?.data?.filter(Number.isFinite)?.length}`))
      .catch((e) => add(`run ERR ${String(e).slice(0, 140)}`));
  }, []);

  return (
    <div style={{ padding: 24, fontFamily: 'monospace' }}>
      <h1>pine engine isolated test</h1>
      {log.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </div>
  );
}
