// PUT/DELETE /api/pinewasm/scripts/[id] — update or remove a saved Pine script.
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const b = (await req.json()) as {
      name?: string;
      code?: string;
      category?: string;
      description?: string;
      kind?: string;
    };
    const code = b.code ?? '';
    if (!code.trim() || code.length > 40_000) {
      return Response.json({ ok: false, error: { message: 'code must be 1-40000 characters' } }, { status: 400 });
    }
    const kind = b.kind === 'pine-strategy' ? 'pine-strategy' : 'pine-indicator';
    const updated = await db.script.update({
      where: { id },
      data: {
        ...(b.name ? { name: b.name.trim().slice(0, 60) } : {}),
        code,
        kind,
        ...(b.category ? { category: b.category } : {}),
        ...(b.description !== undefined ? { description: b.description.slice(0, 400) } : {}),
      },
    });
    return Response.json({ ok: true, data: updated });
  } catch (e) {
    return Response.json({ ok: false, error: { message: e instanceof Error ? e.message : 'update failed' } }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    await db.script.delete({ where: { id } });
    return Response.json({ ok: true, data: { id } });
  } catch (e) {
    return Response.json({ ok: false, error: { message: e instanceof Error ? e.message : 'delete failed' } }, { status: 500 });
  }
}
