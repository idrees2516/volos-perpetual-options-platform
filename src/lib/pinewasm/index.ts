/**
 * PineWASM — the Pine Script v6 engine layer, deeply wired into the product:
 *
 *   • runtime/adapter — compile + run Pine v6 on the platform's bars and
 *     get the same RunResult shape the ScriptLab studio, chart studies and
 *     backtest panels already consume.
 *   • detect — which engine a script runs on (Pine v3-v6 vs VolScript).
 *   • catalog — 20 engine-safe strategies chosen for settings testing.
 *   • sweep-core — pure Settings-Lab helpers (client-safe).
 *   • sweep — the Settings Lab runner: same strategy, different settings,
 *     every combination scored in/out-of-sample by the walk-forward scorer.
 */
export { getPineWasm, pineEngineVersion, seedPineWasmBytes } from './runtime';
export {
  runPine,
  runPineSync,
  validatePine,
  toMarketData,
  pineInputsToSpecs,
  FALLBACK_PALETTE,
} from './adapter';
export type { PineRunOptions } from './adapter';
export { isPineScript, engineOf } from './detect';
export type { ScriptEngine } from './detect';
export {
  STRATEGIES,
  STRATEGY_CATEGORIES,
  strategyById,
} from './catalog';
export type { PineStrategy, PineStrategyCategory } from './catalog';
export {
  axisValues,
  combosOf,
  rankVariants,
  suggestAxis,
  sweepableInputs,
  verdictOf,
  MAX_AXES,
  MAX_COMBOS,
} from './sweep-core';
export type {
  SweepAxis,
  SweepConfig,
  SweepableInput,
  VariantRun,
  VariantVerdict,
} from './sweep-core';
export { sweepVariants } from './sweep';
export type { SweepOpts } from './sweep';
