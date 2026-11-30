/**
 * PineWASM adapter: compiles Pine Script v6 and converts the engine output
 * into the platform's RunResult shape so ScriptChart, BacktestPanel,
 * PerformancePanel, the chart-study bridge and the AI verify loops all work
 * with Pine scripts unmodified.
 */
import type {
  Diagnostic,
  MarketData,
  PineValue,
  PlotSeries,
  RunOptions as EngineRunOptions,
  InputValue,
  VisualSeries,
  FillSeries,
  InputDeclaration,
} from "@aiedge/pinewasm";
import type {
  BacktestResult,
  CompileError,
  InputSpec,
  PlotSpec,
  RunResult,
  ScriptBar,
  ShapeSpec,
  StrategyStats,
  TradeEvent,
} from "@/lib/scriptlang/types";
import { getPineWasm } from "./runtime";

export type PineRunOptions = {
  inputs?: Record<string, number | string | boolean>;
  maxBars?: number | null;
};

const FALLBACK_PALETTE = [
  "#2962FF", "#FF6D00", "#00C853", "#AA00FF", "#FF1744",
  "#00B8D4", "#FFD600", "#6D4C41", "#00E5FF", "#EC407A",
];

/** Map engine plot styles to the platform plot styles. */
function mapPlotStyle(plotStyle: string | undefined): PlotSpec["style"] {
  switch (plotStyle) {
    case "histogram": return "histogram";
    case "area": return "area";
    case "columns": case "column": return "column";
    case "circles": return "circles";
    case "cross": return "cross";
    case "stepline": case "step": return "stepline";
    default: return "line";
  }
}

/** Map engine marker shapes to the platform shape styles. */
function mapShape(shape: string | undefined): ShapeSpec["style"] {
  switch (shape) {
    case "triangleup": return "triangleup";
    case "triangledown": return "triangledown";
    case "circle": return "circle";
    case "cross": return "cross";
    case "square": return "square";
    case "diamond": return "diamond";
    case "arrowup": return "arrowup";
    case "arrowdown": return "arrowdown";
    default: return "label";
  }
}

function mapLocation(loc: string | null | undefined): ShapeSpec["location"] {
  switch (loc) {
    case "abovebar": return "abovebar";
    case "belowbar": return "belowbar";
    default: return "absolute";
  }
}

function pineValueToNumber(v: PineValue): number {
  if (v === null || v === undefined) return Number.NaN;
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "boolean") return v ? 1 : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : Number.NaN;
}

/** Extract "#RRGGBB" + alpha (0..1) from engine color strings like "#08998114". */
function parseCssColor(css: string | null | undefined): { color: string; alpha: number } | null {
  if (!css || typeof css !== "string" || !css.startsWith("#")) return null;
  let hex = css.slice(1);
  let alpha = 1;
  if (hex.length === 8) {
    alpha = Number.parseInt(hex.slice(6, 8), 16) / 255;
    hex = hex.slice(0, 6);
  } else if (hex.length === 4) {
    alpha = Number.parseInt(hex.slice(3, 4).repeat(2), 16) / 255;
    hex = hex.slice(0, 3);
  }
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  if (hex.length !== 6) return null;
  return { color: `#${hex.toUpperCase()}`, alpha: Math.min(1, Math.max(0, alpha)) };
}

function seriesColor(series: PlotSeries["colors"] | undefined, fallback: string): { color: string; alpha: number } {
  const lane = series?.find((c) => c.role === "color") ?? series?.[0];
  if (lane) {
    for (let i = lane.values.length - 1; i >= 0; i--) {
      const v = lane.values[i];
      if (typeof v === "string") {
        const parsed = parseCssColor(v);
        if (parsed) return parsed;
      }
    }
    // try the first string anywhere
    for (const v of lane.values) {
      if (typeof v === "string") {
        const parsed = parseCssColor(v);
        if (parsed) return parsed;
      }
    }
  }
  return { color: fallback, alpha: 1 };
}

function lastColorString(values: readonly PineValue[] | undefined): string | null {
  if (!values) return null;
  for (let i = values.length - 1; i >= 0; i--) {
    const v = values[i];
    if (typeof v === "string" && v.startsWith("#")) return v;
  }
  return null;
}

/** Convert platform bars to engine MarketData. */
export function toMarketData(bars: readonly ScriptBar[]): MarketData {
  return {
    open: bars.map((b) => b.o),
    high: bars.map((b) => b.h),
    low: bars.map((b) => b.l),
    close: bars.map((b) => b.c),
    volume: bars.map((b) => b.v),
    time: bars.map((b) => BigInt(Math.round(b.ts))),
  };
}

/** Compute line/col from a byte offset for diagnostics. */
function offsetToLineCol(source: string, offset: number): { line: number; col: number } {
  let line = 1, col = 1;
  const stop = Math.min(offset, source.length);
  for (let i = 0; i < stop; i++) {
    if (source.charCodeAt(i) === 10) { line++; col = 1; } else col++;
  }
  return { line, col };
}

function diagnosticsToErrors(source: string, diags: readonly Diagnostic[]): CompileError[] {
  return diags
    .filter((d) => d.severity === "error")
    .map((d) => {
      const offset = d.labels?.[0]?.span?.start ?? 0;
      const { line, col } = offsetToLineCol(source, offset);
      return { line, col, message: `${d.code ? `[${d.code}] ` : ""}${d.message}`, stage: "parse" as const };
    });
}

/** Map input declarations to the platform InputSpec form model. */
export function pineInputsToSpecs(inputs: readonly InputDeclaration[]): InputSpec[] {
  const specs: InputSpec[] = [];
  for (const inp of inputs) {
    const defval = inp.defval as Record<string, unknown> | undefined;
    const tag = defval ? Object.keys(defval)[0] : undefined;
    const raw = tag ? (defval as Record<string, unknown>)[tag] : undefined;
    const type: InputSpec["type"] =
      inp.kind === "Int" ? "int"
      : inp.kind === "Float" || inp.kind === "Price" ? "float"
      : inp.kind === "Bool" ? "bool"
      : inp.kind === "Source" ? "source"
      : "string";
    const cons = inp.constraints as unknown as Record<string, Record<string, unknown> | null> | undefined;
    const num = (v: unknown): number | undefined =>
      v === null || v === undefined ? undefined
      : typeof v === "bigint" ? Number(v)
      : typeof v === "number" ? v
      : typeof v === "object" ? Number(Object.values(v as Record<string, unknown>)[0] ?? Number.NaN)
      : undefined;
    specs.push({
      key: String(inp.id),
      title: inp.title ?? `Input ${inp.id}`,
      type,
      def: type === "int" ? Number(raw ?? 0)
        : type === "float" ? Number(raw ?? 0)
        : type === "bool" ? Boolean(raw)
        : type === "source" ? String(raw ?? "close")
        : String(raw ?? ""),
      minval: num(cons?.min),
      maxval: num(cons?.max),
      step: num(cons?.step),
    });
  }
  return specs;
}

/** Convert platform input overrides to the engine's Map format. */
function toEngineInputs(
  decls: readonly InputDeclaration[],
  inputs: Record<string, number | string | boolean> | undefined,
): Map<number, InputValue> | undefined {
  if (!inputs || Object.keys(inputs).length === 0) return undefined;
  const map = new Map<number, InputValue>();
  for (const decl of decls) {
    const key = String(decl.id);
    if (!(key in inputs)) continue;
    const val = inputs[key];
    switch (decl.kind) {
      case "Int":
        map.set(decl.id, { Int: BigInt(Math.round(Number(val))) } as InputValue);
        break;
      case "Float": case "Price":
        map.set(decl.id, { Float: Number(val) } as InputValue);
        break;
      case "Bool":
        map.set(decl.id, { Bool: Boolean(val) } as InputValue);
        break;
      case "Source":
        map.set(decl.id, { Source: String(val) } as unknown as InputValue);
        break;
      default:
        map.set(decl.id, { String: String(val) } as InputValue);
    }
  }
  return map.size ? map : undefined;
}

/** Build StrategyStats from the engine's broker emulator outcome. */
function buildStats(outcome: {
  initialCapital: number; equity: readonly number[]; netProfit: number; grossProfit: number;
  grossLoss: number; closedTrades: number; winTrades: number; lossTrades: number;
  trades: ReadonlyArray<{ entryBar: number; exitBar: number; pnl: number; sign: number; entryPrice: number; exitPrice: number }>;
}, barCount: number, barSeconds: number): StrategyStats {
  const equity = outcome.equity;
  const initial = outcome.initialCapital;
  const finalEquity = equity.length ? equity[equity.length - 1] : initial;
  let peak = initial, maxDd = 0;
  for (const e of equity) {
    if (e > peak) peak = e;
    const dd = peak > 0 ? (peak - e) / peak : 0;
    if (dd > maxDd) maxDd = dd;
  }
  // Sharpe from daily-ish equity returns, annualised by bars per year
  const rets: number[] = [];
  for (let i = 1; i < equity.length; i++) {
    const prev = equity[i - 1];
    if (prev > 0) rets.push(equity[i] / prev - 1);
  }
  const barsPerYear = barSeconds > 0 ? (365 * 86400) / barSeconds : 252;
  let sharpe = 0;
  if (rets.length > 2) {
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
    const sd = Math.sqrt(variance);
    if (sd > 1e-12) sharpe = (mean / sd) * Math.sqrt(barsPerYear);
  }
  const wins = outcome.winTrades, losses = outcome.lossTrades;
  const trades = outcome.closedTrades;
  let hold = 0;
  for (const t of outcome.trades) hold += Math.max(0, t.exitBar - t.entryBar);
  let best = 0, worst = 0;
  for (const t of outcome.trades) {
    const pct = t.entryPrice > 0 ? (t.pnl / (t.entryPrice * Math.abs(t.sign))) * 100 : 0;
    if (pct > best) best = pct;
    if (pct < worst) worst = pct;
  }
  const grossP = outcome.grossProfit, grossL = Math.abs(outcome.grossLoss);
  const expectancy = trades > 0 ? (outcome.netProfit / trades / Math.max(1, initial / 100)) : 0;
  // exposure: bars with an open position / total bars
  const inPos = new Array<boolean>(barCount).fill(false);
  for (const t of outcome.trades) {
    for (let i = Math.max(0, t.entryBar); i < Math.min(barCount, t.exitBar); i++) inPos[i] = true;
  }
  const exposure = barCount > 0 ? inPos.filter(Boolean).length / barCount : 0;
  return {
    initialCapital: initial,
    finalEquity,
    netProfit: outcome.netProfit,
    netProfitPct: initial > 0 ? (outcome.netProfit / initial) * 100 : 0,
    trades,
    wins,
    losses,
    winRate: trades > 0 ? (wins / trades) * 100 : 0,
    profitFactor: grossL > 0 ? grossP / grossL : grossP > 0 ? 99 : 0,
    maxDrawdownPct: maxDd * 100,
    sharpe,
    avgHoldBars: trades > 0 ? hold / trades : 0,
    bestTradePct: best,
    worstTradePct: worst,
    expectancyPct: expectancy,
    exposurePct: exposure * 100,
  };
}

/**
 * Compile and run a Pine Script v6 script on the given bars — synchronous
 * core (the engine is already initialised). Used directly by the chart-study
 * bridge once the wasm is warm, and by the async runPine wrapper.
 */
export function runPineSync(
  mod: Awaited<ReturnType<typeof getPineWasm>>,
  code: string,
  bars: readonly ScriptBar[],
  opts: PineRunOptions = {},
): RunResult {
  const t0 = Date.now();
  const market = toMarketData(bars);

  // First compile to read input declarations for override mapping.
  const compiled = mod.compile(code);
  if (!compiled.success || !compiled.program) {
    const errs = diagnosticsToErrors(code, compiled.diagnostics);
    return {
      ok: false,
      error: errs[0] ?? { line: 0, col: 0, message: "compile failed", stage: "parse" as const },
      kind: "indicator",
      title: "Pine Script",
      overlay: true,
      plots: [], shapes: [], hlines: [], fills: [],
      background: null, barColors: null,
      inputs: [], logs: [], runtimeMs: Date.now() - t0, bars: bars.length,
    };
  }
  const decls = compiled.program.inputs;
  const engineInputs = toEngineInputs(decls, opts.inputs);
  const runOpts: EngineRunOptions = {
    ...(engineInputs ? { inputs: engineInputs } : {}),
    ...(opts.maxBars != null ? { maxBars: Number(opts.maxBars) } : {}),
  };

  const result = mod.runProgram(compiled.program, market, runOpts as never);

  if (result.runtimeErrors.length > 0) {
    const e = result.runtimeErrors[0];
    const lc = e.span ? offsetToLineCol(code, e.span.start) : { line: 0, col: 0 };
    return {
      ok: false,
      error: { line: lc.line, col: lc.col, message: e.message, stage: "runtime" as const },
      kind: "indicator",
      title: "Pine Script",
      overlay: true,
      plots: [], shapes: [], hlines: [], fills: [],
      background: null, barColors: null,
      inputs: pineInputsToSpecs(decls),
      logs: [], runtimeMs: Date.now() - t0, bars: bars.length,
    };
  }

  const isStrategy = !!result.strategy;
  let title = "Pine Script";
  let overlay = true;
  const tMatch = code.match(/(?:indicator|strategy)\s*\(\s*(?:"([^"]+)"|'([^']+)')/);
  if (tMatch) title = tMatch[1] ?? tMatch[2] ?? title;
  overlay = !/overlay\s*=\s*false/.test(code);

  // --- plots ---
  const plots: PlotSpec[] = [];
  const hlines: RunResult["hlines"] = [];
  const shapes: ShapeSpec[] = [];
  const slotToPlotIndex = new Map<number, number>();
  let paletteIdx = 0;

  for (const p of result.plots) {
    const kind = p.style?.kind;
    if (kind === "hline") {
      const price = pineValueToNumber(p.values.find((v) => v !== null) ?? 0);
      const { color, alpha } = seriesColor(p.colors, "#787B86");
      hlines.push({
        title: p.title ?? "level",
        price: Number.isFinite(price) ? price : 0,
        color, alpha,
        dashed: p.style?.lineStyle != null && String(p.style.lineStyle) !== "solid" && String(p.style.lineStyle) !== "0",
        overlay,
      });
      continue;
    }
    if (kind === "plot_shape" || kind === "plot_char" || kind === "plot_arrow") {
      const { color, alpha } = seriesColor(p.colors, FALLBACK_PALETTE[paletteIdx % FALLBACK_PALETTE.length]);
      paletteIdx++;
      shapes.push({
        title: p.title ?? "signal",
        cond: p.values.map((v) => {
          const n = pineValueToNumber(v);
          return Number.isFinite(n) && n !== 0;
        }),
        style: mapShape(p.style?.markerShape ?? (kind === "plot_char" ? "circle" : undefined)),
        location: mapLocation(p.style?.markerLocation),
        color, alpha, overlay,
      });
      continue;
    }
    if (kind !== "plot" && kind !== undefined && kind !== null) continue; // skip unknown kinds
    const { color, alpha } = seriesColor(p.colors, FALLBACK_PALETTE[paletteIdx % FALLBACK_PALETTE.length]);
    paletteIdx++;
    const data = p.values.map(pineValueToNumber);
    slotToPlotIndex.set(p.slot, plots.length);
    plots.push({
      title: p.title ?? `Plot ${p.slot + 1}`,
      data,
      color, alpha,
      width: Math.max(1, Math.min(4, p.style?.lineWidth ?? 1)),
      style: mapPlotStyle(p.style?.plotStyle),
      overlay,
    });
  }

  // --- fills ---
  const fills: RunResult["fills"] = [];
  for (const f of result.fills ?? []) {
    const a = slotToPlotIndex.get(f.plot1);
    const b = slotToPlotIndex.get(f.plot2);
    if (a == null || b == null) continue;
    const lane = f.colors?.find((c) => c.role === "color") ?? f.colors?.[0];
    const css = lastColorString(lane?.values);
    const parsed = parseCssColor(css) ?? { color: "#2962FF", alpha: 0.9 };
    fills.push({
      title: f.title ?? "fill",
      a: { kind: "plot", index: a },
      b: { kind: "plot", index: b },
      color: parsed.color,
      alpha: Math.max(0.05, 1 - parsed.alpha), // engine alpha is opacity fraction
      overlay,
    });
  }

  // --- visuals: bgcolor + barcolor ---
  let background: RunResult["background"] = null;
  let barColors: RunResult["barColors"] = null;
  for (const v of (result.visuals ?? []) as readonly VisualSeries[]) {
    const lane = v.colors?.find((c) => c.role === "color") ?? v.colors?.[0];
    const colors = (lane?.values ?? []).map((val) => {
      if (typeof val !== "string") return null;
      const parsed = parseCssColor(val);
      return parsed ? parsed.color : null;
    });
    if (v.style?.kind === "bgcolor") {
      background = { color: "#2962FF", alpha: 0.9, colors, overlay };
    } else if (v.style?.kind === "barcolor") {
      barColors = { colors, overlay };
    }
  }

  // --- logs ---
  const logs = (result.logs ?? []).map((l) => `[${l.level}] ${l.message}`);

  // --- strategy backtest ---
  let backtest: BacktestResult | null = null;
  const so = result.strategy;
  if (so) {
    const trades: TradeEvent[] = so.trades.map((t, i) => ({
      id: `${t.entryId}-${i}`,
      side: t.sign > 0 ? "long" : "short",
      entryIdx: t.entryBar,
      entryPrice: t.entryPrice,
      exitIdx: t.exitBar,
      exitPrice: t.exitPrice,
      pnl: t.pnl,
      pnlPct: t.entryPrice > 0 ? ((t.exitPrice - t.entryPrice) * (t.sign > 0 ? 1 : -1)) / t.entryPrice * 100 : 0,
      reason: "signal" as const,
      bars: Math.max(0, t.exitBar - t.entryBar),
    }));
    const barSeconds = bars.length > 1 ? Math.round((bars[1].ts - bars[0].ts) / 1000) : 3600;
    const stats = buildStats(so, bars.length, barSeconds);
    const markers: BacktestResult["markers"] = [];
    for (const t of so.trades) {
      markers.push({ idx: t.entryBar, price: t.entryPrice, side: t.sign > 0 ? "long" : "short", kind: "entry", reason: "signal" });
      markers.push({ idx: t.exitBar, price: t.exitPrice, side: t.sign > 0 ? "long" : "short", kind: "exit", reason: "signal" });
    }
    backtest = { stats, equity: [...so.equity], trades, markers };
  }

  return {
    ok: true,
    kind: isStrategy ? "strategy" : "indicator",
    title,
    overlay,
    plots,
    shapes,
    hlines,
    fills,
    background,
    barColors,
    inputs: pineInputsToSpecs(decls),
    logs,
    backtest: backtest ?? undefined,
    runtimeMs: Date.now() - t0,
    bars: bars.length,
  };
}

/**
 * Compile-only validation: returns diagnostics as CompileError[].
 * On the browser main thread this routes through the engine worker.
 */
export async function validatePine(code: string): Promise<{ ok: boolean; errors: CompileError[]; warnings: string[] }> {
  const mod = await getPineWasm();
  const compiled = mod.compile(code);
  const errors = diagnosticsToErrors(code, compiled.diagnostics);
  const warnings = compiled.diagnostics.filter((d) => d.severity === "warning").map((d) => d.message);
  return { ok: compiled.success, errors, warnings };
}

/**
 * Compile and run a Pine Script v6 script (async — loads the engine on
 * first call, then runs synchronously). On the browser main thread this
 * routes through the engine worker (Chrome blocks >4MB sync wasm compiles
 * on the main thread). Returns the platform RunResult.
 */
export async function runPine(
  code: string,
  bars: readonly ScriptBar[],
  opts: PineRunOptions = {},
): Promise<RunResult> {
  const mod = await getPineWasm();
  return runPineSync(mod, code, bars, opts);
}

export { FALLBACK_PALETTE };
export type { Diagnostic, PlotSeries, FillSeries };
