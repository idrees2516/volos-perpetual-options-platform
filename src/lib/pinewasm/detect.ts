// ─────────────────────────────────────────────────────────────────────────────
// Engine detection — one detector so every studio surface (editor, chart,
// backtest, performance, Settings Lab) knows which engine a script runs on:
//
//   • Pine Script v3-v6  → the PineWASM engine (server-side, /api/pinewasm/*)
//   • VolScript          → the in-page scriptlang interpreter
//
// The version annotation is the ONLY reliable discriminator, because
// VolScript also declares indicator("…") / strategy("…") headers — with
// //@version=1. Every catalog Pine script starts with //@version=6.
// ─────────────────────────────────────────────────────────────────────────────

/** Detect a real Pine Script by its version annotation (v3-v6). */
export function isPineScript(code: string): boolean {
  return /^[ \t]*\/\/[ \t]*@version[ \t]*=[ \t]*[3-6]/m.test(code.slice(0, 400));
}

/** Which engine a script will run on. */
export type ScriptEngine = 'pine' | 'volscript';

export function engineOf(code: string): ScriptEngine {
  return isPineScript(code) ? 'pine' : 'volscript';
}
