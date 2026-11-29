// ─────────────────────────────────────────────────────────────────────────────
// Chart Desk — the Pine bridge. Turns ANY Pine Script v6 script into a full
// openalgo-charts IndicatorDescriptor, exactly like the VolScript bridge but
// running on the PineWASM engine (Rust -> WASM CSIL VM) inside the engine
// worker: Chrome blocks >4MB sync wasm compiles on the main thread, so the
// bridge keeps a warm cache of engine results — calc() reads it
// synchronously and any miss fires an async worker run that lands on the
// next data update (the chart feed re-polls every few seconds).
//
// inputs become the study's settings form, plots become chart series, hline
// becomes levels, fill() shades bands, bgcolor()/barcolor() recolor bars,
// and strategy backtests paint their entries/exits on the price chart.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  Bar,
  IndicatorDescriptor,
  IndicatorFillSpec,
  IndicatorInput,
  IndicatorLevel,
  IndicatorMarker,
  IndicatorSettings,
  IndicatorSource,
  IndicatorValues,
  SeriesType,
  IndicatorBackgroundSpec,
} from 'openalgo-charts';
import { runPine } from '@/lib/pinewasm/adapter';
import { BUILTIN_PINE_SCRIPTS, pineProbeBars } from '@/lib/pinewasm/library';
import type { RunResult, ScriptBar, ShapeStyle } from '@/lib/scriptlang/types';
import { takerBuyFor } from './volos-feed';

// ── color helpers (shared shape with the volscript bridge) ──────────────────

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgba(cssColor: string, alpha = 1): string {
  if (cssColor === 'transparent') return 'rgba(0,0,0,0)';
  const rgb = hexToRgb(cssColor);
  if (rgb) return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, alpha))})`;
  if (cssColor.startsWith('rgba') || cssColor.startsWith('rgb')) return cssColor;
  return cssColor;
}

const PLOT_TYPE: Record<string, SeriesType> = {
  line: 'line',
  stepline: 'step',
  histogram: 'histogram',
  column: 'column',
  area: 'area',
  circles: 'line-markers',
  cross: 'line-markers',
};

const MARKER_SHAPE: Record<ShapeStyle, IndicatorMarker['shape']> = {
  triangleup: 'triangleUp',
  triangledown: 'triangleDown',
  circle: 'circle',
  cross: 'cross',
  square: 'square',
  diamond: 'diamond',
  arrowup: 'arrowUp',
  arrowdown: 'arrowDown',
  label: 'labelUp',
};

// ── bar mapping (openalgo Bar[] → ScriptBar[]) ──────────────────────────────

function toScriptBars(bars: readonly Bar[]): ScriptBar[] {
  const out: ScriptBar[] = new Array(bars.length);
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    out[i] = {
      ts: b.time * 1000,
      o: b.open,
      h: b.high,
      l: b.low,
      c: b.close,
      v: b.volume ?? 0,
      tb: b.volume != null ? takerBuyFor(b.time, b.volume) : (b.volume ?? 0) / 2,
    };
  }
  return out;
}

const nulls = (n: number): (number | null)[] => new Array<number | null>(n).fill(null);
const col = (data: number[], n: number): (number | null)[] => {
  // align to n bars: live charts append bars, so pad the tail with gaps
  const out = nulls(n);
  const start = Math.max(0, n - data.length);
  for (let i = 0; i < Math.min(n, data.length); i++) {
    const v = data[data.length - Math.min(n, data.length) + i];
    out[start + i] = Number.isFinite(v) ? v : null;
  }
  return out;
};

// ── the cached engine runner (worker-backed) ────────────────────────────────

type Inputs = Record<string, number | boolean | string>;

function sigOf(code: string, bars: readonly ScriptBar[], inputs: Inputs | undefined): string {
  const last = bars.length ? bars[bars.length - 1].ts : 0;
  return `${code.length}|${bars.length}|${last}|${JSON.stringify(inputs ?? {})}`;
}

export interface PineRunner {
  warm(code: string, bars: readonly ScriptBar[], inputs?: Inputs): Promise<RunResult | null>;
  /** sync cache read — null when this exact request has not landed yet */
  read(code: string, bars: readonly ScriptBar[], inputs?: Inputs): RunResult | null;
  /** last good run for a script (bars may have grown by a few) */
  readLast(code: string): RunResult | null;
}

export function createPineRunner(): PineRunner {
  const cache = new Map<string, RunResult>();
  const lastByCode = new Map<string, RunResult>();
  const inflight = new Set<string>();
  return {
    async warm(code, bars, inputs) {
      const sig = sigOf(code, bars, inputs);
      if (cache.has(sig) || inflight.has(sig)) return cache.get(sig) ?? null;
      inflight.add(sig);
      try {
        const r = await runPine(code, bars, { inputs });
        if (r.ok) {
          cache.set(sig, r);
          lastByCode.set(code, r);
          if (cache.size > 24) cache.delete(cache.keys().next().value as string);
        }
        return r.ok ? r : null;
      } catch {
        return null;
      } finally {
        inflight.delete(sig);
      }
    },
    read(code, bars, inputs) {
      return cache.get(sigOf(code, bars, inputs)) ?? null;
    },
    readLast(code) {
      return lastByCode.get(code) ?? null;
    },
  };
}

export interface PineBridgeOptions {
  id: string;
  name: string;
  code: string;
  category?: string;
}

export interface RegisteredPineScript {
  id: string;
  name: string;
  code: string;
}

const registered = new Map<string, RegisteredPineScript>();

export function getRegisteredPineScript(id: string): RegisteredPineScript | undefined {
  return registered.get(id);
}

export function listRegisteredPineScripts(): RegisteredPineScript[] {
  return [...registered.values()];
}

/** The descriptor factory: ANY Pine v6 script → a full openalgo study. */
export function pineDescriptor(runner: PineRunner, options: PineBridgeOptions): IndicatorDescriptor {
  const { id, name, code } = options;
  const inputs: IndicatorInput[] = [];

  const buildInputs = (r: RunResult): IndicatorInput[] =>
    r.inputs.map<IndicatorInput>((s) => {
      if (s.type === 'int' || s.type === 'float') {
        return {
          key: s.key,
          type: 'number',
          label: s.title,
          default: typeof s.def === 'number' ? s.def : 0,
          min: s.minval,
          max: s.maxval,
          step: s.step ?? (s.type === 'int' ? 1 : undefined),
          group: 'Inputs',
        };
      }
      if (s.type === 'bool') {
        return { key: s.key, type: 'boolean', label: s.title, default: s.def === true, group: 'Inputs' };
      }
      if (s.type === 'source') {
        return {
          key: s.key,
          type: 'source',
          label: s.title,
          default: String(s.def) as IndicatorSource,
          group: 'Inputs',
        };
      }
      return { key: s.key, type: 'text', label: s.title, default: String(s.def), group: 'Inputs' };
    });

  let lastRun: RunResult | null = null;

  const desc: IndicatorDescriptor = {
    id,
    name,
    category: options.category ?? 'Pine Script',
    placement: 'onchart',
    hasSource: true,
    inputs,
    plots: [{ key: 'pending', type: 'line', title: name, style: { color: '#2dd4bf' } }],
    calc(bars: readonly Bar[], settings: Readonly<IndicatorSettings>): IndicatorValues {
      if (!bars.length) return {};
      const scriptBars = toScriptBars(bars);
      const settingsInputs: Inputs = (settings ?? {}) as Inputs;
      const r = runner.read(code, scriptBars, settingsInputs) ?? runner.readLast(code);
      if (!r || !r.ok) {
        // fire the worker run; values land on the next data update
        void runner.warm(code, scriptBars, settingsInputs);
        return {};
      }
      if (inputs.length === 0 && r.inputs.length) {
        const built = buildInputs(r);
        inputs.push(...built);
        (desc as unknown as { inputs: IndicatorInput[] }).inputs = built;
      }
      const values: IndicatorValues = {};
      for (let i = 0; i < r.plots.length; i++) {
        values[`p${i}`] = col(r.plots[i].data, bars.length);
      }
      for (let j = 0; j < r.hlines.length; j++) values[`h${j}`] = new Array(bars.length).fill(r.hlines[j].price);
      lastRun = r;
      return values;
    },
    markers(ctx): readonly IndicatorMarker[] {
      const r = lastRun;
      if (!r) return [];
      const out: IndicatorMarker[] = [];
      for (const s of r.shapes) {
        for (let i = 0; i < ctx.bars.length; i++) {
          if (!s.cond[i]) continue;
          const b = ctx.bars[i];
          const below = s.location !== 'abovebar';
          const shape: IndicatorMarker['shape'] =
            s.style === 'label' ? (below ? 'labelDown' : 'labelUp') : (MARKER_SHAPE[s.style] ?? 'circle');
          out.push({
            time: b.time,
            position: below ? 'belowBar' : 'aboveBar',
            shape,
            size: 'small',
            color: rgba(s.color, Math.max(0.55, s.alpha)),
            text: s.text,
            bold: Boolean(s.text),
          });
        }
      }
      if (r.backtest) {
        for (const m of r.backtest.markers) {
          const b = ctx.bars[m.idx];
          if (!b) continue;
          if (m.kind === 'entry') {
            out.push({
              time: b.time,
              position: m.side === 'long' ? 'belowBar' : 'aboveBar',
              shape: m.side === 'long' ? 'triangleUp' : 'triangleDown',
              size: 'small',
              color: m.side === 'long' ? '#4ade80' : '#fb7185',
              text: `${m.side === 'long' ? 'L' : 'S'} @${m.price.toFixed(1)}`,
            });
          } else {
            out.push({
              time: b.time,
              position: 'atPrice',
              price: m.price,
              shape: 'cross',
              size: 'tiny',
              color: '#a1a1aa',
              text: 'X',
            });
          }
        }
      }
      return out;
    },
    levels(): readonly IndicatorLevel[] {
      const r = lastRun;
      if (!r) return [];
      return r.hlines.map((h) => ({
        price: h.price,
        color: rgba(h.color, Math.max(0.4, h.alpha)),
        title: h.title,
        dashed: h.dashed,
        lineWidth: 1,
      }));
    },
    background(): readonly IndicatorBackgroundSpec[] | readonly (string | null)[] {
      const r = lastRun;
      if (!r?.background) return [];
      return r.background.colors.map((c) =>
        c && c !== 'transparent' ? rgba(c, Math.min(0.85, Math.max(0.06, r.background!.alpha))) : null,
      );
    },
    barColors(): readonly (string | null)[] {
      const r = lastRun;
      if (!r?.barColors) return [];
      return r.barColors.colors;
    },
  };

  registered.set(id, { id, name, code });
  return desc;
}

/** Finalize placement/plots/inputs from a probe run (called after it lands). */
function applyProbe(desc: IndicatorDescriptor, r0: RunResult): void {
  if (!r0.ok) return;
  (desc as unknown as { placement: 'onchart' | 'pane' }).placement = r0.overlay ? 'onchart' : 'pane';
  const fillSpecs: IndicatorFillSpec[] = r0.fills.map((f) => {
    const keyOf = (e: { kind: 'plot' | 'hline'; index: number }) => (e.kind === 'plot' ? `p${e.index}` : `h${e.index}`);
    return {
      between: [keyOf(f.a), keyOf(f.b)] as [string, string],
      colorUp: rgba(f.color, Math.min(0.9, Math.max(0.08, f.alpha * 0.4))),
      colorDown: rgba(f.color, Math.min(0.9, Math.max(0.08, f.alpha * 0.4))),
      opacity: Math.min(0.9, Math.max(0.08, f.alpha * 0.4)),
    };
  });
  if (fillSpecs.length) (desc as unknown as { fills?: readonly IndicatorFillSpec[] }).fills = fillSpecs;
}

export function slugifyPineScript(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'pine-script'
  );
}

/** Build + register a Pine script descriptor (probe runs in the worker). */
export async function registerPineScript(
  registerIndicator: (d: IndicatorDescriptor) => void,
  id: string,
  name: string,
  code: string,
  runner: PineRunner,
): Promise<IndicatorDescriptor> {
  const d = pineDescriptor(runner, { id, name, code });
  registerIndicator(d);
  // probe: synthetic bars warm the cache and finalize the descriptor
  const probe = await runner.warm(code, pineProbeBars(300), undefined);
  if (probe) {
    const inputs: IndicatorInput[] = (d as unknown as { inputs: IndicatorInput[] }).inputs;
    inputs.length = 0;
    const built = probe.inputs.map<IndicatorInput>((s) => {
      if (s.type === 'int' || s.type === 'float') {
        return { key: s.key, type: 'number', label: s.title, default: typeof s.def === 'number' ? s.def : 0, min: s.minval, max: s.maxval, step: s.step ?? (s.type === 'int' ? 1 : undefined), group: 'Inputs' };
      }
      if (s.type === 'bool') return { key: s.key, type: 'boolean', label: s.title, default: s.def === true, group: 'Inputs' };
      if (s.type === 'source') return { key: s.key, type: 'source', label: s.title, default: String(s.def) as IndicatorSource, group: 'Inputs' };
      return { key: s.key, type: 'text', label: s.title, default: String(s.def), group: 'Inputs' };
    });
    inputs.push(...built);
    (d as unknown as { plots: unknown[] }).plots = probe.plots.map((p, i) => {
      const key = `p${i}`;
      const type: SeriesType = PLOT_TYPE[p.style] ?? 'line';
      return {
        key,
        type,
        title: p.title,
        style: { color: rgba(p.color, p.alpha), lineWidth: Math.max(1, Math.min(4, p.width)) },
        colorKey: key,
      };
    });
    applyProbe(d, probe);
    registerIndicator(d); // re-register the finalized descriptor
  }
  return d;
}

/**
 * Register the whole curated TradeIQ Pine catalog (plus the editor draft)
 * as chart studies. Probes run in the engine worker; registration completes
 * as each probe lands (never blocks the chart boot).
 */
export async function registerPineStudies(
  registerIndicator: (d: never) => void,
  editorScript?: { code: string; name: string } | null,
): Promise<void> {
  const runner = createPineRunner();
  for (const s of BUILTIN_PINE_SCRIPTS) {
    try {
      await registerPineScript(registerIndicator as never, `pine:${slugifyPineScript(s.name)}`, s.name, s.code, runner);
    } catch {
      /* a bad catalog script must never block the rest */
    }
  }
  if (editorScript?.code) {
    try {
      await registerPineScript(
        registerIndicator as never,
        `pine:${slugifyPineScript(editorScript.name || 'Pine script')}`,
        editorScript.name || 'Pine script',
        editorScript.code,
        runner,
      );
    } catch {
      /* draft script may be mid-edit */
    }
  }
}

/** Push a Pine script from Pine Lab to the Chart Desk (register + switch view). */
export async function pushPineScriptToChart(code: string, name?: string): Promise<'pushed' | 'queued'> {
  const { useChartDesk } = await import('./chart-push');
  const title =
    name ?? code.match(/(?:indicator|strategy)\s*\(\s*(?:"([^"]+)"|'([^']+)')/)?.[1] ?? 'Pine Script';
  const id = `pine:${slugifyPineScript(title)}`;
  const target = getPinePushTarget();
  if (target) {
    const ok = await target(id, title, code);
    if (ok) {
      useChartDesk.getState().pushScriptName(title);
      await setPersistedView('chartdesk');
      return 'pushed';
    }
  }
  // no live chart (or push rejected) — queue it: the chartdesk bootstrap
  // registers the pending pine script the moment it boots
  useChartDesk.getState().setPendingPine({ code, name: title });
  await setPersistedView('chartdesk');
  return 'queued';
}

async function setPersistedView(v: string) {
  const { setPersistedString } = await import('@/hooks/use-persisted-state');
  setPersistedString('volos-view', v);
}

// live-chart push target — wired by price-chart-view through setPinePushTarget
type PinePushTarget = (id: string, name: string, code: string) => Promise<boolean>;
let pinePushTarget: PinePushTarget | null = null;

export function setPinePushTarget(fn: PinePushTarget | null): void {
  pinePushTarget = fn;
}

function getPinePushTarget(): PinePushTarget | null {
  return pinePushTarget;
}
