// POST /api/pinewasm/validate — compile-check a Pine Script v6 source and
// return structured diagnostics (errors with line/col + warnings) without
// running it. Used by the editor health badge and the AI repair loops.
import { guard, qOk, qErr } from '@/lib/quant/http';
import { validatePine } from '@/lib/pinewasm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return guard(async () => {
    const b = (await req.json()) as { code?: string };
    const code = b.code ?? '';
    if (!code.trim() || code.length > 40_000) return qErr('code must be 1-40000 characters', 400);
    const v = await validatePine(code);
    return qOk(v, {});
  });
}
