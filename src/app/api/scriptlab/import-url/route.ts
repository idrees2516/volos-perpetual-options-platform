// POST /api/scriptlab/import-url — fetch a web page (TradingView script page,
// blog post, GitHub file, gist…), extract Pine Script code blocks and return
// them for import. Uses Firecrawl when FIRECRAWL_API_KEY is configured;
// plain fetch + regex extraction as the no-key fallback (works for GitHub
// raw files and simple pages).
import { guard, qOk, qErr } from '@/lib/quant/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Extracted {
  title: string;
  code: string;
}

const FENCE_RE = /```(?:pine|pinescript)?\s*\n([\s\S]*?)```/g;

function looksPine(code: string): boolean {
  const head = code.slice(0, 400);
  return (
    /\/\/\s*@version\s*=\s*[1-6]/.test(head) ||
    /^\s*(indicator|strategy|library)\s*\(/m.test(code)
  );
}

async function firecrawlScrape(url: string, key: string): Promise<{ markdown: string; title: string } | null> {
  try {
    const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, formats: ['markdown'], onlyMainContent: true, waitFor: 4000 }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { success?: boolean; data?: { markdown?: string; metadata?: { title?: string } } };
    if (!j.success || !j.data?.markdown) return null;
    return { markdown: j.data.markdown, title: j.data.metadata?.title ?? url };
  } catch {
    return null;
  }
}

async function plainFetch(url: string): Promise<{ text: string; title: string } | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VolOS-Import/1.0)' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 2_000_000) return null;
    return { text, title: url };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  return guard(async () => {
    const body = (await req.json()) as { url?: string };
    const url = body.url?.trim();
    if (!url || !/^https?:\/\//i.test(url)) return qErr('a valid http(s) url is required', 400);

    const key = process.env.FIRECRAWL_API_KEY;
    let markdown: string | null = null;
    let title = url;

    if (key) {
      const fc = await firecrawlScrape(url, key);
      if (fc) {
        markdown = fc.markdown;
        title = fc.title;
      }
    }
    const fetchMode = key && markdown ? 'firecrawl' : 'plain';
    if (!markdown) {
      const pf = await plainFetch(url);
      if (!pf) return qErr(`could not fetch ${url}${key ? ' (firecrawl + plain fetch both failed)' : ' (no FIRECRAWL_API_KEY configured, plain fetch failed)'}`, 502);
      markdown = pf.text;
      title = pf.title;
    }

    // extract pine code blocks — fenced first, then heuristics for raw .pine
    const found: Extracted[] = [];
    const seen = new Set<string>();
    for (const m of markdown.matchAll(FENCE_RE)) {
      const code = m[1]!.trim();
      if (code.length > 40 && looksPine(code) && !seen.has(code.slice(0, 200))) {
        seen.add(code.slice(0, 200));
        found.push({ title, code });
      }
    }
    if (!found.length && looksPine(markdown.slice(0, 4000))) {
      // raw pine file (github raw, gist raw, pastebin)
      const vm = markdown.match(/\/\/\s*@version[^\n]*\n[\s\S]{200,}/);
      if (vm) found.push({ title, code: vm[0].trim() });
    }

    if (!found.length) return qErr('no Pine Script code blocks found on that page', 422);

    return qOk(
      {
        url,
        title,
        fetchMode,
        blocks: found.slice(0, 8).map((f, i) => ({
          index: i,
          title: f.code.match(/(?:indicator|strategy|library)\s*\(\s*"([^"]+)"/)?.[1] ?? `Block ${i + 1}`,
          code: f.code,
        })),
      },
      { sources: ['import-url'] },
    );
  });
}
