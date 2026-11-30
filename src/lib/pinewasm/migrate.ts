/**
 * Pine Script v4/v5 → v6 migrator.
 *
 * The PineWASM engine compiles STRICT v6 — but most Pine code on the internet
 * (GitHub collections, blogs, older TradingView publications) is still v4/v5.
 * This migrator rewrites the common, mechanical v4/v5 constructs to v6 so ANY
 * pasted or fetched script becomes runnable:
 *
 *   v4 → v6 (the full ladder)
 *     • //@version bump
 *     • study( → indicator(
 *     • input(...) with type=/defval= → typed input.int/float/bool/string/
 *       source/timeframe calls (defval inferred when type= is absent)
 *     • bare TA calls → ta.* (sma, ema, crossover, highest, vwap, security…)
 *     • bare math calls → math.* (round, abs, max, min, pow, sqrt, avg…)
 *     • tostring( → str.tostring(
 *     • security( → request.security(
 *     • iff(a, b, c) → (a ? b : c)
 *     • `when=` args on strategy.* calls → hoisted `if <cond>` blocks
 *       (when= was removed in v5)
 *     • transp= on plot-family calls → folded into color.new(color, transp)
 *     • bare v4 color names in color= context → color.<name>
 *   v5 → v6
 *     • //@version bump (v6 is a near-superset of v5 for these constructs)
 *
 * Everything is best-effort and transparent: `migratePine()` reports each
 * change it made, and the result still goes through the compiler — anything
 * the migrator could not handle surfaces as a normal compile error the
 * editor's "fix with AI" resolver can then repair.
 */

// ── argument-list parsing ─────────────────────────────────────────────────────

/** split a call's argument source on top-level commas (parens/brackets/strings respected) */
export function splitArgs(src: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      cur += ch;
      i++;
      while (i < src.length) {
        cur += src[i];
        if (src[i] === '\\' && i + 1 < src.length) {
          cur += src[i + 1];
          i += 2;
          continue;
        }
        if (src[i] === quote) break;
        i++;
      }
      i++;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
      i++;
      continue;
    }
    cur += ch;
    i++;
  }
  if (cur.trim()) out.push(cur);
  return out.map((a) => a.trim()).filter(Boolean);
}

/** find the matching close paren for the open paren at `openIdx` (-1 if none) */
export function matchParen(src: string, openIdx: number): number {
  let depth = 0;
  let i = openIdx;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === quote) break;
        i++;
      }
      i++;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

/** parse one `name=value` argument (returns null for positional) */
function parseKwarg(arg: string): { key: string; value: string } | null {
  // `key = value` where key is an identifier (dotted keys like input.source are
  // positional values of a different arg, handled before this is called)
  const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(arg);
  if (!m) return null;
  return { key: m[1], value: m[2].trim() };
}

// ── input(...) rewrites ───────────────────────────────────────────────────────

const INPUT_TYPE_MAP: Record<string, string> = {
  'input.integer': 'int',
  'input.float': 'float',
  'input.bool': 'input.bool',
  'input.boolean': 'input.bool',
  'input.string': 'string',
  'input.source': 'source',
  'input.resolution': 'timeframe',
  'input.timeframe': 'timeframe',
  'input.symbol': 'symbol',
  'input.session': 'session',
  'input.color': 'color',
  'input.time': 'time',
  'input.price': 'price',
};

const SOURCE_DEFAULTS = new Set(['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4', 'hlcc4', 'volume']);

/** infer the input.* family from a defval expression */
function inferInputKind(defval: string): string {
  const d = defval.trim();
  if (/^(true|false)$/.test(d)) return 'bool';
  if (/^".*"$/.test(d)) return 'string';
  if (/^#[0-9a-fA-F]{6,8}$/.test(d)) return 'color';
  if (SOURCE_DEFAULTS.has(d)) return 'source';
  if (/^-?\d+$/.test(d)) return 'int';
  if (/^-?\d*\.\d+$/.test(d) || /^-?\d+\.?$/.test(d) || /^-?\d*\.?\d+(e-?\d+)?$/i.test(d)) return 'float';
  // a bare identifier default (variable holding a color/source/number) — the
  // least surprising v6 mapping is a plain input() without a family
  return 'plain';
}

/** rewrite one v4-style input(...) call to its v6 typed form. returns null when unchanged */
export function rewriteInputCall(callSrc: string): string | null {
  // callSrc is the full `input(...)` text
  const open = callSrc.indexOf('(');
  const close = matchParen(callSrc, open);
  if (close < 0) return null;
  const inner = callSrc.slice(open + 1, close);
  const args = splitArgs(inner);
  if (!args.length) return null;

  const kwargs = new Map<string, string>();
  let positional: string[] = [];
  for (const a of args) {
    const kw = parseKwarg(a);
    if (kw && !['minval', 'maxval', 'step', 'options', 'confirm', 'group', 'tooltip', 'inline', 'display'].includes(kw.key)) {
      // defval / title / type (v4) — capture, keep order later
      if (kw.key === 'defval' || kw.key === 'title' || kw.key === 'type') kwargs.set(kw.key, kw.value);
      else positional.push(a);
    } else if (kw) {
      kwargs.set(kw.key, kw.value);
    } else {
      positional.push(a);
    }
  }
  // positional order in v4: input(defval, title)
  let defval = kwargs.get('defval');
  let title = kwargs.get('title');
  let type = kwargs.get('type');
  if (positional.length >= 1 && defval === undefined) defval = positional.shift();
  if (positional.length >= 1 && title === undefined && /^".*"$/.test(positional[0])) {
    title = positional.shift();
  }
  if (defval === undefined) return null;

  let kind = 'plain';
  if (type && INPUT_TYPE_MAP[type]) kind = INPUT_TYPE_MAP[type];
  else kind = inferInputKind(defval);

  const rest = positional.filter((p) => {
    const kw = parseKwarg(p);
    return !kw || !['defval', 'title', 'type'].includes(kw.key);
  });
  // kwargs that are NOT defval/title/type go back as named args
  for (const [k, v] of kwargs) {
    if (!['defval', 'title', 'type'].includes(k)) rest.push(`${k}=${v}`);
  }

  if (kind === 'plain') {
    // unknown family — emit input(defval, "title", …) which v6 accepts
    const t = title ?? '""';
    return `input(${defval}, ${t}${rest.length ? ', ' + rest.join(', ') : ''})`;
  }
  const fn = kind === 'source' || kind === 'timeframe' || kind === 'symbol' || kind === 'session' || kind === 'price' || kind === 'time'
    ? `input.${kind}`
    : `input.${kind === 'input.bool' ? 'bool' : kind}`;
  const t = title ?? '""';
  return `${fn}(${defval}, ${t}${rest.length ? ', ' + rest.join(', ') : ''})`;
}

// ── when= hoisting ────────────────────────────────────────────────────────────

/** rewrite `strategy.xxx(…, when=COND)` → `if COND` + indented call without when.
 *  Returns the rewritten full source. */
export function hoistWhenArgs(src: string): { src: string; count: number } {
  let count = 0;
  let out = '';
  let i = 0;
  const callRe = /\bstrategy\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = callRe.exec(src))) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(src, open);
    if (close < 0) continue;
    const inner = src.slice(open + 1, close);
    if (!/\bwhen\s*=/.test(inner)) continue;
    const args = splitArgs(inner);
    const whenIdx = args.findIndex((a) => /^when\s*=/.test(a));
    if (whenIdx < 0) continue;
    const whenExpr = args[whenIdx]!.slice('when='.length).trim();
    const kept = args.filter((_, idx) => idx !== whenIdx);
    const callText = `strategy.${m[1]}(${kept.join(', ')})`;
    // indentation of the original call line
    const lineStart = src.lastIndexOf('\n', m.index) + 1;
    const indentMatch = /^[ \t]*/.exec(src.slice(lineStart, m.index));
    const indent = indentMatch ? indentMatch[0] : '';
    const replacement = `if ${whenExpr}\n${indent}    ${callText}`;
    out += src.slice(last, m.index) + replacement;
    last = close + 1;
    count++;
    callRe.lastIndex = close + 1;
  }
  out += src.slice(last);
  return { src: out, count };
}

// ── transp folding ────────────────────────────────────────────────────────────

const V4_COLORS = [
  'aqua', 'aqua', 'black', 'blue', 'fuchsia', 'gray', 'green', 'lime', 'maroon',
  'navy', 'olive', 'purple', 'red', 'silver', 'teal', 'white', 'yellow', 'orange',
];

/** fold `transp=N` (removed in v5) into color.new(color, N) on plot-family calls */
export function foldTransp(src: string): { src: string; count: number } {
  let count = 0;
  let out = src;
  const callRe = /\b(study|indicator|plot|plotshape|plotchar|plotcandle|plotarrow|bgcolor|barcolor|fill|hline|plotbar)\s*\(/g;
  let m: RegExpExecArray | null;
  const edits: Array<{ from: number; to: number; text: string }> = [];
  while ((m = callRe.exec(out))) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(out, open);
    if (close < 0) continue;
    const inner = out.slice(open + 1, close);
    const transpM = /,?\s*transp\s*=\s*([^,)]+)/.exec(inner);
    if (!transpM) continue;
    const transpVal = transpM[1].trim();
    let newInner = inner.slice(0, transpM.index) + inner.slice(transpM.index + transpM[0].length);
    // fold into color= if present and not already color.new
    const colorM = /color\s*=\s*([^,]+(?:\([^)]*\))?[^,]*)/.exec(newInner);
    if (colorM && !/color\.new\s*\(/.test(colorM[1])) {
      const colorExpr = colorM[1].trim();
      newInner = newInner.slice(0, colorM.index) + `color=color.new(${colorExpr}, ${transpVal})` + newInner.slice(colorM.index + colorM[0].length);
    }
    edits.push({ from: open + 1, to: close, text: newInner });
    count++;
  }
  // apply edits back-to-front
  for (let i = edits.length - 1; i >= 0; i--) {
    const e = edits[i]!;
    out = out.slice(0, e.from) + e.text + out.slice(e.to);
  }
  return { src: out, count };
}

// ── call renames ──────────────────────────────────────────────────────────────

const TA_RENAMES = [
  'sma', 'ema', 'wma', 'vwma', 'rma', 'rsi', 'macd', 'stoch', 'atr', 'tr', 'cci',
  'cmo', 'cog', 'dmi', 'sar', 'bb', 'bbw', 'crossover', 'crossunder', 'cross',
  'highest', 'lowest', 'highestbars', 'lowestbars', 'barssince', 'valuewhen',
  'change', 'roc', 'dev', 'stdev', 'variance', 'correlation', 'linreg', 'median',
  'mode', 'percentile_linear_interpolation', 'percentile_nearest_rank', 'range',
  'rising', 'falling', 'pivothigh', 'pivotlow', 'vwap', 'wpr', 'obv', 'tsf',
  'tsi', 'mom', 'mfi', 'kurtosis', 'skew', 'cum', 'wma', 'hma',
] as const;

const MATH_RENAMES = [
  'round', 'abs', 'max', 'min', 'pow', 'sqrt', 'log', 'log10', 'exp', 'sign',
  'ceil', 'floor', 'avg', 'sum', 'random', 'todegrees', 'toradians',
] as const;

function renameCalls(src: string, names: readonly string[], prefix: string): number {
  let count = 0;
  let out = src;
  for (const name of names) {
    // NOT preceded by a dot or word char (ta.ema, math.max, my_ema stay), must be a call
    const re = new RegExp(`(?<![.\\w])${name}\\s*\\(`, 'g');
    out = out.replace(re, () => {
      count++;
      return `${prefix}.${name}(`;
    });
  }
  return count;
}

/** bare v4 color names in `color= red` / `color=red)` contexts → color.red */
export function bareColors(src: string): { src: string; count: number } {
  let count = 0;
  let out = src;
  for (const c of V4_COLORS) {
    const re = new RegExp(`(color\\s*=\\s*)(${c})(?=[,\\)])`, 'g');
    out = out.replace(re, (_all, pre: string) => {
      count++;
      return `${pre}color.${c}`;
    });
  }
  return { src: out, count };
}

/** iff(a, b, c) → (a ? b : c) — v4 conditional function removed in v5 */
export function rewriteIff(src: string): { src: string; count: number } {
  let count = 0;
  let out = src;
  const re = /(?<![.\w])iff\s*\(/g;
  let m: RegExpExecArray | null;
  const edits: Array<{ from: number; to: number; text: string }> = [];
  while ((m = re.exec(out))) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(out, open);
    if (close < 0) continue;
    const args = splitArgs(out.slice(open + 1, close));
    if (args.length !== 3) continue;
    edits.push({ from: m.index, to: close + 1, text: `(${args[0]} ? ${args[1]} : ${args[2]})` });
    count++;
    re.lastIndex = close + 1;
  }
  for (let i = edits.length - 1; i >= 0; i--) {
    const e = edits[i]!;
    out = out.slice(0, e.from) + e.text + out.slice(e.to);
  }
  return { src: out, count };
}

// ── exit-persistence repair ───────────────────────────────────────────────────

interface ExitCall {
  id: string;
  fromEntry: string | null;
  stopExpr: string | null;
  limitExpr: string | null;
  restKwargs: string[];
}

/** parse one strategy.exit(...) call into its parts */
function parseExitCall(callText: string): ExitCall | null {
  const open = callText.indexOf('(');
  const close = matchParen(callText, open);
  if (close < 0) return null;
  const args = splitArgs(callText.slice(open + 1, close));
  if (!args.length) return null;
  const exit: ExitCall = { id: '', fromEntry: null, stopExpr: null, limitExpr: null, restKwargs: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    const kw = parseKwarg(a);
    if (i === 0 && !kw) {
      exit.id = a;
    } else if (i === 1 && !kw) {
      exit.fromEntry = a; // positional form: strategy.exit("id", "entryId", …)
    } else if (kw?.key === 'from_entry') {
      exit.fromEntry = kw.value;
    } else if (kw?.key === 'stop') {
      exit.stopExpr = kw.value;
    } else if (kw?.key === 'limit') {
      exit.limitExpr = kw.value;
    } else if (kw) {
      exit.restKwargs.push(a);
    }
  }
  if (!exit.id) return null;
  return exit;
}

const indentOf = (line: string): number => (line.match(/^[ \t]*/) ?? [''])[0]!.length;

/**
 * Repair the PineWASM exit-persistence trap on imported strategies:
 *
 *  • `strategy.exit` declared ONCE inside the entry `if` does not persist on
 *    this engine (TradingView keeps such orders active until filled) — the
 *    stop/limit levels are captured into var floats at entry and the exit is
 *    re-declared every bar while the position is open (entry-capture shape).
 *  • the engine fills orders on the ENTRY bar, so unguarded exits resolve
 *    same-bar (TradingView fills at next bar open) — every re-declared exit
 *    carries a `bar_index > entryBar` guard so exits start on the next bar.
 *
 * Returns the repaired source + the list of repairs.
 */
export function fixExitPersistence(src: string): { src: string; changes: string[] } {
  const changes: string[] = [];
  let lines = src.split('\n');

  const isExitLine = (l: string) => /^\s*strategy\.exit\s*\(/.test(l);
  const isEntryLine = (l: string) => /^\s*strategy\.(entry|order)\s*\(/.test(l);

  // find if-blocks that contain BOTH entry and exit calls
  type Block = { start: number; bodyEnd: number; indent: number; exits: number[]; entries: number[] };
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (!/^\s*(if|else if|for|while)\b/.test(l)) continue;
    const indent = indentOf(l);
    let j = i + 1;
    const exits: number[] = [];
    const entries: number[] = [];
    while (j < lines.length) {
      const bl = lines[j]!;
      if (!bl.trim()) {
        j++;
        continue;
      }
      if (indentOf(bl) <= indent) break;
      if (isExitLine(bl)) exits.push(j);
      if (isEntryLine(bl)) entries.push(j);
      j++;
    }
    if (exits.length && entries.length) blocks.push({ start: i, bodyEnd: j, indent, exits, entries });
  }

  const hasTopLevelExit = lines.some((l) => isExitLine(l) && indentOf(l) === 0);
  if (!blocks.length && !hasTopLevelExit) return { src, changes };

  // declarations injected after the strategy() line
  const decls: string[] = ['var int _entryBar = na'];
  let touched = 0;

  // stamp _entryBar after every strategy.entry call (separate line, same indent + 4)
  const stampEntries = () => {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]!;
      if (!isEntryLine(l) || /_entryBar := bar_index/.test(l)) continue;
      const indent = ' '.repeat(indentOf(l));
      lines.splice(i + 1, 0, `${indent}_entryBar := bar_index`);
      i++;
    }
  };

  // ── blocks: capture levels at entry + re-declare while in position ────────
  // process DESCENDING so earlier (lower) line numbers stay valid; apply every
  // edit immediately (no deferred injections).
  for (const b of [...blocks].sort((x, y) => y.start - x.start)) {
    // skip if followed by else (inserting would break the chain)
    let next = b.bodyEnd;
    while (next < lines.length && !lines[next]!.trim()) next++;
    if (next < lines.length && /^\s*else\b/.test(lines[next]!)) continue;
    let dir: 'long' | 'short' | null = null;
    for (const e of b.entries) {
      if (/strategy\.long\b/.test(lines[e]!)) { dir = 'long'; break; }
      if (/strategy\.short\b/.test(lines[e]!)) { dir = 'short'; break; }
    }
    if (!dir) continue;
    const sign = dir === 'long' ? '>' : '<';
    const sfx = dir === 'long' ? 'L' : 'S';
    for (const ex of [...b.exits].sort((a, z) => z - a)) {
      let callText = lines[ex]!.trim();
      let endLine = ex;
      while (matchParen(callText, callText.indexOf('(')) < 0 && endLine + 1 < lines.length) {
        endLine++;
        callText += ' ' + lines[endLine]!.trim();
      }
      const parsed = parseExitCall(callText);
      if (!parsed) continue;
      if (!parsed.stopExpr && !parsed.limitExpr) continue; // relative-only: leave untouched
      const varSl = `_xsl${sfx}${touched}`;
      const varTp = `_xtp${sfx}${touched}`;
      const indent = ' '.repeat(indentOf(lines[ex]!));
      const captures: string[] = [];
      if (parsed.stopExpr) {
        decls.push(`var float ${varSl} = na`);
        captures.push(`${varSl} := ${parsed.stopExpr}`);
      }
      if (parsed.limitExpr) {
        decls.push(`var float ${varTp} = na`);
        captures.push(`${varTp} := ${parsed.limitExpr}`);
      }
      // replace the exit call line(s) with the capture assignments
      lines.splice(ex, endLine - ex + 1, ...captures.map((c) => `${indent}${c}`));
      // re-declared exit right after the block body
      const redecl = [
        `if strategy.position_size ${sign} 0 and bar_index > _entryBar`,
        `    strategy.exit(${parsed.id}${parsed.fromEntry ? `, from_entry=${parsed.fromEntry}` : ''}${parsed.stopExpr ? `, stop=${varSl}` : ''}${parsed.limitExpr ? `, limit=${varTp}` : ''}${parsed.restKwargs.length ? ', ' + parsed.restKwargs.join(', ') : ''})`,
      ];
      // recompute bodyEnd: captures may have changed the line count
      let be = b.start + 1;
      while (be < lines.length) {
        const bl = lines[be]!;
        if (!bl.trim()) { be++; continue; }
        if (indentOf(bl) <= b.indent) break;
        be++;
      }
      lines.splice(be, 0, ...redecl);
      touched++;
      changes.push(`exit ${parsed.id} captured at entry + re-declared while in position`);
    }
  }

  // ── top-level unguarded exits: gate to the bar AFTER entry ────────────────
  let gatedTopLevel = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (!isExitLine(l) || indentOf(l) !== 0) continue;
    let prev = i - 1;
    while (prev >= 0 && !lines[prev]!.trim()) prev--;
    if (prev >= 0 && /strategy\.position_size/.test(lines[prev]!)) continue;
    let callText = l.trim();
    let endLine = i;
    while (matchParen(callText, callText.indexOf('(')) < 0 && endLine + 1 < lines.length) {
      endLine++;
      callText += ' ' + lines[endLine]!.trim();
    }
    lines.splice(i, endLine - i + 1, 'if strategy.position_size != 0 and bar_index > _entryBar', `    ${callText}`);
    i++;
    gatedTopLevel = true;
  }
  if (gatedTopLevel) changes.push('top-level exits gated to fire from the bar after entry');

  if (touched > 0 || gatedTopLevel) {
    stampEntries();
    // the strategy() declaration may span multiple lines — find its END
    const declIdx = lines.findIndex((l) => /^\s*strategy\s*\(/.test(l));
    if (declIdx >= 0) {
      let acc = lines[declIdx]!;
      let end = declIdx;
      while (matchParen(acc, acc.indexOf('(')) < 0 && end + 1 < lines.length) {
        end++;
        acc += ' ' + lines[end]!.trim();
      }
      lines.splice(end + 1, 0, ...decls.map((d) => d));
    }
  }

  return { src: lines.join('\n'), changes };
}

export interface MigrateResult {
  code: string;
  fromVersion: number | null;
  changes: string[];
}

/** detect the //@version of a script (null when absent) */
export function pineVersionOf(code: string): number | null {
  const m = /\/\/\s*@version\s*=\s*(\d)/.exec(code);
  return m ? Number(m[1]) : null;
}

/** normalize engine-hostile kwargs that silently kill trading on PineWASM:
 *  `initial_capital=N` (small capital + fraction-of-equity sizing rounds
 *  order qty to 0 → zero fills) is dropped from strategy() headers. Percent
 *  results are capital-scale-invariant, so this only restores trading. */
export function normalizeForEngine(code: string): { code: string; changes: string[] } {
  const changes: string[] = [];
  let out = code;
  // strip initial_capital from the strategy(...) declaration only
  const stratRe = /(?<![.\w])strategy\s*\(/g;
  let m: RegExpExecArray | null;
  const edits: Array<{ from: number; to: number; text: string }> = [];
  while ((m = stratRe.exec(out))) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(out, open);
    if (close < 0) continue;
    const inner = out.slice(open + 1, close);
    const capM = /,?\s*initial_capital\s*=\s*[^,)]+/.exec(inner);
    if (!capM) continue;
    edits.push({
      from: open + 1,
      to: close,
      text: inner.slice(0, capM.index) + inner.slice(capM.index + capM[0].length),
    });
    changes.push('initial_capital= dropped (small capital breaks qty sizing on this engine)');
    stratRe.lastIndex = close + 1;
  }
  for (let i = edits.length - 1; i >= 0; i--) {
    const e = edits[i]!;
    out = out.slice(0, e.from) + e.text + out.slice(e.to);
  }
  return { code: out, changes };
}

/** THE import pipeline: migrate (v4/v5 → v6) + repair exit persistence +
 *  normalize engine-hostile kwargs. Every imported script — pasted, uploaded
 *  or fetched from the web — goes through this before it compiles. */
export function prepareForEngine(code: string): { code: string; changes: string[]; fromVersion: number | null } {
  const mig = migratePine(code);
  const fix = fixExitPersistence(mig.code);
  const norm = normalizeForEngine(fix.src);
  return {
    code: norm.code,
    fromVersion: mig.fromVersion,
    changes: [...mig.changes, ...fix.changes, ...norm.changes],
  };
}

/** rewrite every v4-style input(...) call in the source */
function rewriteAllInputs(src: string): { src: string; count: number } {
  let count = 0;
  let out = '';
  let last = 0;
  const re = /(?<![.\w])input\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const open = m.index + m[0].length - 1;
    const close = matchParen(src, open);
    if (close < 0) continue;
    const callText = src.slice(m.index, close + 1);
    const rewritten = rewriteInputCall(callText);
    if (rewritten && rewritten !== callText) {
      out += src.slice(last, m.index) + rewritten;
      last = close + 1;
      count++;
    }
    re.lastIndex = close + 1;
  }
  out += src.slice(last);
  return { src: out, count };
}

/** migrate a Pine script to v6. Scripts already v6 (or versionless) pass through. */
export function migratePine(code: string): MigrateResult {
  const version = pineVersionOf(code);
  const changes: string[] = [];
  let out = code;

  if (version === null || version >= 6) {
    // native v6 (or versionless): still normalize the spaced "// @version=6"
    // pretty-comment form to the canonical //@version=6 header
    const norm = /\/\/\s*@version\s*=\s*6/.test(code) && !code.includes('//@version=6')
      ? code.replace(/\/\/\s*@version\s*=\s*6/, '//@version=6')
      : code;
    return { code: norm, fromVersion: version, changes };
  }

  if (version <= 5) {
    // v4 AND v5: plain input(...) → typed input.int/float/bool/string/source.
    // v5 sources widely use bare input(); the engine only accepts "unchanged
    // numeric input" references (e.g. inside ta.supertrend) when the input is
    // TYPED, so this rewrite is what makes migrated v5 strategies trade.
    const r = rewriteAllInputs(out);
    if (r.count) {
      out = r.src;
      if (version === 5) changes.push(`${r.count} plain input() call(s) → typed input.int/float/string…`);
      else changes.push(`${r.count} input() call(s) → typed input.int/float/string/source…`);
    }
  }

  if (version <= 4) {
    // study → indicator
    if (/(?<![.\w])study\s*\(/.test(out)) {
      out = out.replace(/(?<![.\w])study\s*\(/g, 'indicator(');
      changes.push('study() → indicator()');
    }
  }

  // v4 AND v5: bare TA/math calls → namespaced (v5 sources normally already
  // use ta.* — the lookbehind leaves those untouched; bare calls would not
  // compile in either version, so renaming is strictly a repair)
  {
    // bare TA calls → ta.*
    const nTa = renameCalls(out, TA_RENAMES, 'ta');
    if (nTa) changes.push(`${nTa} call(s) → ta.*`);
    out = ((): string => {
      let s = out;
      for (const name of TA_RENAMES) {
        s = s.replace(new RegExp(`(?<![.\\w])${name}\\s*\\(`, 'g'), `ta.${name}(`);
      }
      return s;
    })();
    // bare math calls → math.*
    const nMath = renameCalls(out, MATH_RENAMES, 'math');
    if (nMath) changes.push(`${nMath} call(s) → math.*`);
    out = ((): string => {
      let s = out;
      for (const name of MATH_RENAMES) {
        s = s.replace(new RegExp(`(?<![.\\w])${name}\\s*\\(`, 'g'), `math.${name}(`);
      }
      return s;
    })();
    // security → request.security
    if (/(?<![.\w])security\s*\(/.test(out)) {
      out = out.replace(/(?<![.\w])security\s*\(/g, 'request.security(');
      changes.push('security() → request.security()');
    }
    // tostring → str.tostring
    if (/(?<![.\w])tostring\s*\(/.test(out)) {
      out = out.replace(/(?<![.\w])tostring\s*\(/g, 'str.tostring(');
      changes.push('tostring() → str.tostring()');
    }
    // iff → ternary
    const rIff = rewriteIff(out);
    if (rIff.count) {
      out = rIff.src;
      changes.push(`${rIff.count} iff() → ternary`);
    }
    // bare colors
    const rCol = bareColors(out);
    if (rCol.count) {
      out = rCol.src;
      changes.push(`${rCol.count} bare color name(s) → color.*`);
    }
  }

  // v4 AND v5 constructs
  // v4 boolean direction args on strategy.entry/order → strategy.long/short
  if (/strategy\.(entry|order)\s*\([^)]*,\s*(true|false)\s*[,)]/.test(out)) {
    out = out.replace(
      /(strategy\.(?:entry|order)\s*\(\s*"[^"]*"\s*,\s*)(true|false)(?=\s*[,)])/g,
      (_all, pre: string, dir: string) => `${pre}${dir === 'true' ? 'strategy.long' : 'strategy.short'}`,
    );
    changes.push('boolean direction args → strategy.long/short');
  }
  // transp= folding (removed in v5)
  const rTr = foldTransp(out);
  if (rTr.count) {
    out = rTr.src;
    changes.push(`${rTr.count} transp= arg(s) folded into color.new()`);
  }
  // when= hoisting (removed in v5)
  const rW = hoistWhenArgs(out);
  if (rW.count) {
    out = rW.src;
    changes.push(`${rW.count} when= arg(s) hoisted into if blocks`);
  }
  // version bump last so the header reflects the migrated source
  out = out.replace(/\/\/\s*@version\s*=\s*\d/, '//@version=6');
  changes.push(`//@version=${version} → //@version=6`);

  return { code: out, fromVersion: version, changes };
}
