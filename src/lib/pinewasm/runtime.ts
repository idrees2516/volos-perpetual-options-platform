/**
 * PineWASM runtime loader.
 *
 * Loads @aiedge/pinewasm (Rust compiler + CSIL VM compiled to WASM) once per
 * JS realm:
 *   • Node (API routes, tests): read the .wasm bytes from node_modules.
 *   • Browser main thread / Web Worker: fetch /pinewasm/pinewasm_bg.wasm
 *     (copied into public/). NOTE: Chrome forbids synchronous compilation of
 *     large wasm modules on the MAIN thread, so browser consumers must go
 *     through the worker (src/lib/pinewasm/worker.ts) — this loader is only
 *     used directly server-side.
 */
import type {
  CompileOptions,
  CompileResult,
  IncrementalSession,
  MarketData,
  RunOptions,
  RunResult as PineWasmRunResult,
} from "@aiedge/pinewasm";

type PineWasmModule = {
  initSync: (input: { module: Buffer | ArrayBuffer | WebAssembly.Module }) => unknown;
  /** wasm-bindgen async init — legal on the browser main thread at any size */
  default: (module_or_path: ArrayBuffer) => Promise<unknown>;
  compile: (source: string, options?: CompileOptions | null) => CompileResult;
  compileAndRun: (
    source: string,
    market_data: MarketData,
    compile_options?: CompileOptions | null,
    run_options?: RunOptions | null,
  ) => PineWasmRunResult;
  runProgram: (
    program: unknown,
    market_data: MarketData,
    run_options?: RunOptions | null,
  ) => PineWasmRunResult;
  IncrementalSession: new (program: unknown, bars: MarketData) => IncrementalSession;
  version: () => unknown;
};

let loadPromise: Promise<PineWasmModule> | null = null;

const isNode = typeof process !== "undefined" && !!process.versions?.node;

let externalBytes: ArrayBuffer | null = null;

/** Seed the engine with bytes fetched elsewhere (e.g. the main thread
 *  transferring the wasm into the worker — some embedded browsers cannot
 *  fetch from inside workers at all). */
export function seedPineWasmBytes(bytes: ArrayBuffer): void {
  if (externalBytes || loadPromise) return;
  externalBytes = bytes;
}

async function loadModule(): Promise<PineWasmModule> {
  const mod = (await import("@aiedge/pinewasm")) as unknown as PineWasmModule;
  if (isNode) {
    // server only — the node: scheme is left to the runtime (never bundled)
    const { readFileSync } = await import(/* webpackIgnore: true */ "node:fs");
    const { createRequire } = await import(/* webpackIgnore: true */ "node:module");
    const candidates: string[] = [];
    try {
      const req = createRequire(import.meta.url);
      candidates.push(req.resolve("@aiedge/pinewasm/pinewasm_bg.wasm"));
    } catch {
      /* fall through to heuristic paths */
    }
    candidates.push("node_modules/@aiedge/pinewasm/pinewasm_bg.wasm");
    candidates.push("public/pinewasm/pinewasm_bg.wasm");
    let bytes: Buffer | null = null;
    let lastErr: unknown = null;
    for (const p of candidates) {
      try {
        bytes = readFileSync(p);
        if (bytes.length > 0) break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!bytes) {
      throw new Error(`pinewasm_bg.wasm not found (${String(lastErr)})`);
    }
    mod.initSync({ module: bytes });
  } else {
    // Browser (main thread or worker): Chrome forbids SYNCHRONOUS compilation
    // of large wasm modules on the main thread, so instantiate asynchronously
    // through wasm-bindgen's async init — the exported compile/run APIs are
    // still synchronous afterwards.
    const bytes = externalBytes ?? await (await fetch("/pinewasm/pinewasm_bg.wasm")).arrayBuffer();
    await mod.default(bytes);
  }
  return mod;
}

/** Get the initialised PineWASM module (cached per realm). */
export function getPineWasm(): Promise<PineWasmModule> {
  if (!loadPromise) {
    loadPromise = loadModule().catch((err) => {
      loadPromise = null; // allow retry after a failure
      throw err;
    });
  }
  return loadPromise;
}

/** Engine version string, or null when unavailable. */
export async function pineEngineVersion(): Promise<string | null> {
  try {
    const mod = await getPineWasm();
    const v = mod.version() as { compilerVersion?: string } | null;
    return v?.compilerVersion ?? null;
  } catch {
    return null;
  }
}
