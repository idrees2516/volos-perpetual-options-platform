/**
 * PineWASM integration — public API.
 *
 * Pine Script v6 compiled by @aiedge/pinewasm (Rust -> WASM, CSIL bytecode
 * VM + broker emulator), adapted to the platform RunResult contract so every
 * existing chart, backtest, and AI surface works with Pine scripts.
 */
export { getPineWasm, pineEngineVersion } from "./runtime";
export { runPine, validatePine, toMarketData, pineInputsToSpecs, FALLBACK_PALETTE } from "./adapter";
export type { PineRunOptions } from "./adapter";
export { PINE_CATEGORIES, BUILTIN_PINE_SCRIPTS, pineCategoryCounts, defaultPineScript, pineProbeBars } from "./library";
export type { PineLibraryScript, PineCategory } from "./library";
