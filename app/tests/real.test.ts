import { describe, it, expect } from 'vitest';
import real from './fixture-horarios-real.json';
import plan from '../src/data/plan-1985.json';
import { parsear } from '../src/horarios/adaptadores';
import { crearVinculador } from '../src/horarios/comisiones';

describe('horarios reales publicados', () => {
  it('se parsean y se vinculan con el plan', () => {
    const h = parsear(JSON.stringify(real), 'json');
    expect(h.catedras.length).toBeGreaterThan(10);
    const v = crearVinculador(plan as any);
    const sin = h.catedras.filter((c: any) => !v(c.materia));
    process.stderr.write(JSON.stringify(['periodo', h.periodo, 'version', (h as any).version, 'sin vincular:', sin.map((c: any) => c.materia)])+'\n');
    expect(sin.length).toBeLessThanOrEqual(2);
  });
});
