// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { desdeHTML } from '../src/horarios/adaptadores';

describe('adaptador HTML de academica.psi.uba.ar', () => {
  it('Ver154: teóricos, seminarios y comisiones, heredando el número de comisión', () => {
    const d = desdeHTML(readFileSync('tests/fixtures/fixture_ver154_34.html', 'utf8'));
    expect(d.periodo).toBe('2027/3');
    const c = d.catedras[0];
    expect(c.id).toBe(34);
    expect(c.materia).toBe('Historia de la Psicología');
    const com1 = c.clases.filter((k) => k.tipo_bloque === 'Comisiones' && k.grupo === '1');
    expect(com1.map((k) => k.dia)).toEqual(['lunes', 'miercoles']);
    expect(com1[0].obligatorios).toBe('I - A');
  });
  it('Ope154: listado de cátedras', () => {
    const d = desdeHTML(readFileSync('tests/fixtures/fixture_ope154.html', 'utf8'));
    expect(d.catedras.length).toBeGreaterThan(0);
  });
});
