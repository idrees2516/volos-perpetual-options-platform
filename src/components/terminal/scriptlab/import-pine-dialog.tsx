'use client';

// ─────────────────────────────────────────────────────────────────────────────
// ImportPineDialog — the pine import flow, three ways:
//
//   PASTE  drop any Pine Script (v3-v6) from TradingView / a blog / a YouTube
//         description into the textarea (or load a .pine file)
//   URL   paste a page URL — the server (Firecrawl when configured) fetches
//         it and lists every Pine code block found, pick one to import
//
// EVERY import runs through the engine import pipeline FIRST:
//   • v4/v5 sources auto-migrate to v6 (typed inputs, ta.*/math.* renames,
//     when= hoisting, transp folding, iff → ternary…)
//   • the exit-persistence trap is repaired (levels captured at entry, exit
//     re-declared while in position, exits gated to the bar after entry)
//   • engine-hostile kwargs normalized (initial_capital dropped)
// The changes are shown transparently; anything the pipeline could not fix
// still surfaces as a compile error the "fix with AI" resolver can repair.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useRef, useState } from 'react';
import { Upload, TreePine, Braces, CircleAlert, Globe, ClipboardPaste, Loader2, ArrowRight, Wrench } from 'lucide-react';
import { useScriptLab } from '@/stores/scriptlab-store';
import { isPineScript } from '@/lib/scriptlang/unified';
import { prepareForEngine, pineVersionOf } from '@/lib/pinewasm/migrate';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Mode = 'paste' | 'url';

interface UrlBlock {
  index: number;
  title: string;
  code: string;
}

export function ImportPineDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { loadScript, rerun, bars } = useScriptLab();
  const [mode, setMode] = useState<Mode>('paste');
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlErr, setUrlErr] = useState<string | null>(null);
  const [urlBlocks, setUrlBlocks] = useState<UrlBlock[] | null>(null);
  const [urlFetchMode, setUrlFetchMode] = useState<string>('');
  const fileRef = useRef<HTMLInputElement>(null);

  // the paste flow: raw text → pipeline → migrated code + change log
  const trimmed = text.trim();
  const version = trimmed ? pineVersionOf(trimmed) : null;
  const prepared = trimmed ? prepareForEngine(trimmed) : null;
  const engine = prepared && isPineScript(prepared.code) ? 'pine' : trimmed ? 'volscript' : null;
  const title = trimmed.match(/(?:indicator|strategy)\("([^"]+)"/)?.[1] ?? null;
  const migrated = version !== null && version < 6;

  const doImport = (codeToImport?: string) => {
    const src = (codeToImport ?? prepared?.code ?? '').trim();
    if (!src) return;
    const prep = prepareForEngine(src);
    const name =
      src.match(/(?:indicator|strategy)\("([^"]+)"/)?.[1] ??
      `Imported ${isPineScript(src) ? 'Pine' : 'Script'} ${new Date().toISOString().slice(11, 19)}`;
    loadScript({
      name,
      code: prep.code,
      category: isPineScript(src) ? 'web-strategies' : 'trend',
      description: prep.changes.length
        ? `Imported — engine pipeline applied: ${prep.changes.join('; ')}`
        : 'Imported Pine Script — runs on the PineWASM engine',
    });
    if (bars) setTimeout(() => rerun({ code: prep.code, inputs: {} }), 0);
    onOpenChange(false);
    setText('');
    setUrl('');
    setUrlBlocks(null);
    setNote(null);
  };

  const fetchUrl = async () => {
    if (!url.trim()) return;
    setUrlBusy(true);
    setUrlErr(null);
    setUrlBlocks(null);
    try {
      const res = await fetch('/api/scriptlab/import-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const j = (await res.json()) as {
        success?: boolean;
        data?: { blocks?: UrlBlock[]; fetchMode?: string; title?: string };
        error?: { message?: string };
      };
      if (!j.success || !j.data?.blocks?.length) {
        setUrlErr(j.error?.message ?? 'no Pine code found on that page');
      } else {
        setUrlBlocks(j.data.blocks);
        setUrlFetchMode(j.data.fetchMode ?? '');
      }
    } catch {
      setUrlErr('request failed — is the dev server running?');
    } finally {
      setUrlBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[680px] border-zinc-800 bg-zinc-950">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[13px] text-zinc-100">
            <Upload className="h-3.5 w-3.5 text-violet-400" />
            import a pine script
          </DialogTitle>
        </DialogHeader>

        {/* mode switch — paste vs url */}
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
            {([['paste', 'paste / file', <ClipboardPaste key="p" className="h-3 w-3" />], ['url', 'from url', <Globe key="u" className="h-3 w-3" />]] as const).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => setMode(id as Mode)}
                className={`flex items-center gap-1 rounded px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
                  mode === id ? 'bg-violet-950/60 text-violet-300 ring-1 ring-violet-500/30' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {icon} {label}
              </button>
            ))}
          </div>
          <span className="text-[9px] text-zinc-600">
            every import auto-migrates v3-v5 → v6 + repairs the engine&apos;s exit trap
          </span>
        </div>

        {mode === 'paste' ? (
          <div className="flex flex-col gap-2.5">
            <p className="text-[10px] leading-relaxed text-zinc-500">
              Paste any <span className="font-semibold text-violet-300">Pine Script</span> (v3-v6) from TradingView,
              a blog, a YouTube description — or load a <span className="font-mono">.pine</span> file. The import
              pipeline rewrites v4/v5 constructs to v6, captures once-at-entry stops/targets so they persist, and
              normalizes capital kwargs — then it compiles on the PineWASM engine and applies to the chart like
              every catalog strategy.
            </p>

            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setNote(null);
              }}
              spellCheck={false}
              placeholder={'//@version=6\nstrategy("My Strategy", overlay=true)\n…'}
              className="h-40 w-full resize-none rounded-md border border-zinc-800 bg-[#07090d] p-2.5 font-mono text-[10px] leading-relaxed text-zinc-200 outline-none focus:border-violet-700/60"
            />

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".pine,.txt,.text,text/plain"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const t = await f.text();
                    setText(t);
                    setNote(`loaded ${f.name} — ${t.split('\n').length} lines`);
                  } catch {
                    setNote('could not read that file');
                  }
                  if (fileRef.current) fileRef.current.value = '';
                }}
              />
              <Button
                variant="outline"
                size="sm"
                className="h-7 border-zinc-800 bg-zinc-950 px-2 text-[10px]"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-3 w-3" /> file…
              </Button>

              {engine && (
                <span
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider ring-1 ${
                    engine === 'pine'
                      ? 'bg-violet-950/60 text-violet-300 ring-violet-500/30'
                      : 'bg-teal-950/60 text-teal-300 ring-teal-500/30'
                  }`}
                  title={engine === 'pine' ? '//@version detected — runs on the PineWASM engine' : 'no //@version header — runs as VolScript'}
                >
                  {engine === 'pine' ? <TreePine className="h-2.5 w-2.5" /> : <Braces className="h-2.5 w-2.5" />}
                  {engine === 'pine' ? 'pine · pinewasm' : 'volscript'}
                </span>
              )}
              {migrated && (
                <span
                  className="flex items-center gap-1 rounded-full bg-amber-950/60 px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-500/30"
                  title={prepared?.changes.join('\n')}
                >
                  <Wrench className="h-2.5 w-2.5" /> v{version} → v6 · {prepared?.changes.length ?? 0} rewrites
                </span>
              )}
              {prepared && prepared.changes.length > 0 && !migrated && (
                <span
                  className="flex items-center gap-1 rounded-full bg-amber-950/60 px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-500/30"
                  title={prepared.changes.join('\n')}
                >
                  <Wrench className="h-2.5 w-2.5" /> {prepared.changes.length} engine repair(s)
                </span>
              )}
              {engine === 'volscript' && (
                <span className="flex items-center gap-1 text-[9px] text-amber-400/90">
                  <CircleAlert className="h-2.5 w-2.5" /> no //@version header — add one for the real pine engine
                </span>
              )}
              {note && <span className="text-[9px] text-zinc-500">{note}</span>}

              <Button
                size="sm"
                className="ml-auto h-7 gap-1 bg-violet-600 px-3 text-[10px] font-semibold text-zinc-950 hover:bg-violet-500"
                disabled={!trimmed}
                onClick={() => doImport()}
              >
                import &amp; run <ArrowRight className="h-3 w-3" />
              </Button>
            </div>

            {migrated && prepared && (
              <details className="rounded-md border border-zinc-800/80 bg-zinc-950/40 px-2.5 py-1.5">
                <summary className="cursor-pointer text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                  migration rewrites applied
                </summary>
                <ul className="mt-1 space-y-0.5 pl-3">
                  {prepared.changes.map((c, i) => (
                    <li key={i} className="list-disc font-mono text-[9px] text-zinc-400">{c}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <p className="text-[10px] leading-relaxed text-zinc-500">
              Paste a page URL — a TradingView script page, a blog post, a GitHub file. The server fetches it
              (Firecrawl when configured, plain fetch otherwise), extracts every Pine code block, and each one
              imports through the same migration + repair pipeline as a paste.
            </p>
            <div className="flex items-center gap-2">
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://github.com/user/repo/blob/main/strategy.pine"
                className="h-8 border-zinc-800 bg-[#07090d] font-mono text-[10px] text-zinc-200"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void fetchUrl();
                }}
              />
              <Button
                size="sm"
                className="h-8 gap-1 bg-violet-600 px-3 text-[10px] font-semibold text-zinc-950 hover:bg-violet-500"
                disabled={!url.trim() || urlBusy}
                onClick={() => void fetchUrl()}
              >
                {urlBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Globe className="h-3 w-3" />} fetch
              </Button>
            </div>

            {urlErr && <p className="text-[10px] text-rose-400">{urlErr}</p>}

            {urlBlocks && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[9px] uppercase tracking-wider text-zinc-500">
                  {urlBlocks.length} pine block{urlBlocks.length === 1 ? '' : 's'} found
                  {urlFetchMode === 'firecrawl' ? ' · via firecrawl' : ''}
                </p>
                <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                  {urlBlocks.map((b) => {
                    const bv = pineVersionOf(b.code);
                    return (
                      <button
                        key={b.index}
                        onClick={() => doImport(b.code)}
                        className="group flex w-full items-center gap-2 rounded-md border border-zinc-800 bg-zinc-900/40 px-2.5 py-1.5 text-left transition hover:border-violet-700/60 hover:bg-violet-950/30"
                      >
                        <TreePine className="h-3 w-3 shrink-0 text-violet-400/80" />
                        <span className="min-w-0 flex-1 truncate text-[10.5px] font-medium text-zinc-200">{b.title}</span>
                        <span className="shrink-0 font-mono text-[8px] text-zinc-500">
                          v{bv ?? '?'} · {b.code.split('\n').length} lines
                        </span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-zinc-600 opacity-0 transition group-hover:opacity-100" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
