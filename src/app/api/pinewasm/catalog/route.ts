// GET /api/pinewasm/catalog — the Pine strategy catalog with each strategy's
// compiled input specs and suggested sweep ladders, so the Settings Lab can
// offer "test different settings of the same strategy" in one click. Input
// specs are compiled once per server process and cached.
import { guard, qOk, qErr } from '@/lib/quant/http';
import { STRATEGIES, STRATEGY_CATEGORIES } from '@/lib/pinewasm/catalog';
import { getPineWasm, pineInputsToSpecs, sweepableInputs, suggestAxis } from '@/lib/pinewasm';
import type { SweepAxis } from '@/lib/pinewasm';
import type { InputSpec } from '@/lib/scriptlang/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CatalogEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  code: string;
  inputs: InputSpec[];
  suggestedAxes: SweepAxis[];
}

const specCache = new Map<string, InputSpec[]>();

async function inputsOf(code: string): Promise<InputSpec[]> {
  const mod = await getPineWasm();
  const compiled = mod.compile(code);
  if (!compiled.success || !compiled.program) {
    throw new Error('catalog script failed to compile');
  }
  return pineInputsToSpecs(compiled.program.inputs);
}

export async function GET() {
  return guard(async () => {
    const strategies: CatalogEntry[] = [];
    for (const s of STRATEGIES) {
      let inputs: InputSpec[] = specCache.get(s.id) ?? [];
      if (!inputs.length) {
        try {
          inputs = await inputsOf(s.code);
          specCache.set(s.id, inputs);
        } catch (e) {
          return qErr(`strategy '${s.id}' does not compile: ${e instanceof Error ? e.message : String(e)}`, 500);
        }
      }
      const sweepable = sweepableInputs(inputs);
      strategies.push({
        id: s.id,
        name: s.name,
        category: s.category,
        description: s.description,
        code: s.code,
        inputs,
        suggestedAxes: sweepable.slice(0, 3).map(suggestAxis),
      });
    }
    return qOk({ categories: STRATEGY_CATEGORIES, strategies }, {});
  });
}
