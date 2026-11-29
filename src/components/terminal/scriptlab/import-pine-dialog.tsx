'use client';

// ─────────────────────────────────────────────────────────────────────────────
// ImportPineDialog — the pine v6 import flow. Paste any Pine Script (or drop
// a .pine/.txt file) from TradingView / anywhere on the internet: it loads
// straight into the editor and runs on the SAME engine the chart uses —
// real Pine (//@version 3-6) compiles on PineWASM, anything else runs as
// VolScript. If the import fails to compile (the engine supports a large but
// not complete slice of Pine), the editor's status strip already offers
// "fix with AI" — the resolver repairs it on the live dataset until it runs.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useRef, useState } from 'react';
import { Upload, TreePine, Braces, CircleAlert } from 'lucide-react';
import { useScriptLab } from '@/stores/scriptlab-store';
import { isPineScript } from '@/lib/scriptlang/unified';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export function ImportPineDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { loadScript, rerun, bars } = useScriptLab();
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const trimmed = text.trim();
  const engine = isPineScript(trimmed) ? 'pine' : trimmed ? 'volscript' : null;
  const title = trimmed.match(/(?:indicator|strategy)\("([^"]+)"/)?.[1] ?? null;

  const doImport = () => {
    if (!trimmed) return;
    const name =
      title ??
      `Imported ${engine === 'pine' ? 'Pine' : 'Script'} ${new Date().toISOString().slice(11, 19)}`;
    loadScript({
      name,
      code: trimmed,
      category: engine === 'pine' ? 'structure' : 'trend',
      description: engine === 'pine' ? 'Imported Pine Script — runs on the PineWASM engine' : 'Imported script — runs as VolScript',
    });
    if (bars) setTimeout(() => rerun({ code: trimmed, inputs: {} }), 0);
    onOpenChange(false);
    setText('');
    setNote(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[640px] border-zinc-800 bg-zinc-950">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[13px] text-zinc-100">
            <Upload className="h-3.5 w-3.5 text-violet-400" />
            import a pine script
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-2.5">
          <p className="text-[10px] leading-relaxed text-zinc-500">
            Paste any <span className="font-semibold text-violet-300">Pine Script v6</span> (v3-v5 works too) from TradingView,
            a blog, a YouTube description — or load a <span className="font-mono">.pine</span> / <span className="font-mono">.txt</span> file.
            Real Pine compiles on the PineWASM engine and applies to the chart + backtest like every catalog strategy;
            if it hits a compile error, one click on <span className="text-violet-300">fix with AI</span> repairs it on the live dataset.
          </p>

          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setNote(null);
            }}
            spellCheck={false}
            placeholder={'//@version=6\nstrategy("My Strategy", overlay=true)\n…'}
            className="h-44 w-full resize-none rounded-md border border-zinc-800 bg-[#07090d] p-2.5 font-mono text-[10px] leading-relaxed text-zinc-200 outline-none focus:border-violet-700/60"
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
              onClick={doImport}
            >
              import &amp; run
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
