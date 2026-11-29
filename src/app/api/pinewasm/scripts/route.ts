// GET/POST /api/pinewasm/scripts — the trader's saved Pine library (SQLite).
// GET lists newest-first (kind='pine' only); POST upserts by name. The
// curated TradeIQ catalog lives in code (src/lib/pinewasm/library.ts).
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NAME_RE = /^[\w\-.: ]{1,60}$/;
const PINE_CATEGORY_KEYS = new Set([
  'tradeiq-momentum', 'tradeiq-mean-reversion', 'tradeiq-volatility', 'tradeiq-volume',
  'tradeiq-smart-money', 'tradeiq-scalping', 'tradeiq-ai', 'core', 'my-pine',
]);

export async function GET() {
  try {
    const rows = await db.script.findMany({
      where: { kind: { startsWith: 'pine' } },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    return Response.json({ ok: true, data: rows });
  } catch (e) {
    return Response.json({ ok: false, error: { message: e instanceof Error ? e.message : 'db error' } }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as {
      name?: string;
      code?: string;
      category?: string;
      description?: string;
      kind?: string;
    };
    const name = (b.name ?? '').trim();
    const code = b.code ?? '';
    if (!NAME_RE.test(name)) return Response.json({ ok: false, error: { message: 'name must be 1-60 word/spacing characters' } }, { status: 400 });
    if (!code.trim() || code.length > 40_000) return Response.json({ ok: false, error: { message: 'code must be 1-40000 characters' } }, { status: 400 });
    const category = b.category && PINE_CATEGORY_KEYS.has(b.category) ? b.category : 'my-pine';
    const kind = b.kind === 'pine-strategy' ? 'pine-strategy' : 'pine-indicator';
    const description = (b.description ?? '').slice(0, 400);

    const saved = await db.script.upsert({
      where: { name },
      create: { name, code, category, kind, description },
      update: { code, category, kind, description },
    });
    return Response.json({ ok: true, data: saved });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'save failed';
    return Response.json({ ok: false, error: { message: msg } }, { status: 500 });
  }
}
