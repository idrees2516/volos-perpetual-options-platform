// ─────────────────────────────────────────────────────────────────────────────
// Unified script runner. The Chart Desk studio runs TWO script engines:
//
//   • VolScript — the platform's pine-style DSL (scriptlang interpreter,
//     synchronous, in-page)
//   • Pine Script v6 — real Pine on the PineWASM engine (Rust → WASM CSIL
//     VM, async, worker-backed in the browser / node wasm server-side)
//
// One detector + one runner so every studio surface (editor, backtest,
// performance, simulation, variants sweep, AI loop, chart apply) can run
// EITHER language unmodified: the RunResult contract is shared.
// ─────────────────────────────────────────────────────────────────────────────

import { runScript } from './internal';
import { runPine } from '@/lib/pinewasm/adapter';
import type { RunOptions, RunResult, ScriptBar } from './types';

/**
 * Detect a real Pine Script by its version annotation — the ONLY reliable
 * discriminator, because VolScript also declares `indicator("…")` /
 * `strategy("…")` headers. Every catalog Pine script starts with
 * `//@version=6` (v5 ports keep their own header and run fine too).
 */
export function isPineScript(code: string): boolean {
  return /^[ \t]*\/\/[ \t]*@version[ \t]*=[ \t]*[3-6]/m.test(code.slice(0, 400));
}

/** Which engine a script will run on. */
export type ScriptEngine = 'pine' | 'volscript';

export function engineOf(code: string): ScriptEngine {
  return isPineScript(code) ? 'pine' : 'volscript';
}

/**
 * Run a script on the right engine. Pine runs are async (the wasm engine
 * compiles off-thread); VolScript stays synchronous behind the same await.
 */
export async function runUnified(
  code: string,
  bars: ScriptBar[],
  opts: RunOptions = {},
): Promise<RunResult> {
  if (isPineScript(code)) {
    return runPine(code, bars, { inputs: opts.inputs });
  }
  return runScript(code, bars, opts);
}
