// Vincula cátedras con materias del plan, arma las clases de una comisión y detecta choques.
import type { Plan } from '../domain/types';
import type { Catedra, Clase } from './tipos';
import { minutos } from './tipos';

export function normNombre(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/^\s*\d+\s*-\s*/, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function crearVinculador(plan: Plan) {
  const idx = new Map<string, string>();
  for (const m of plan.materias) {
    idx.set(normNombre(m.nombre), m.id);
    for (const a of m.alias ?? []) idx.set(normNombre(a), m.id);
  }
  return (nombreMateria: string): string | null => {
    const n = normNombre(nombreMateria);
    if (idx.has(n)) return idx.get(n)!;
    // Coincidencia parcial: el nombre del sitio suele traer sufijos o abreviaturas.
    for (const [k, v] of idx) if (k.length > 8 && (n.startsWith(k) || k.startsWith(n))) return v;
    return null;
  };
}

export function comisionesDe(c: Catedra): string[] {
  return [...new Set(c.clases.filter((k) => k.tipo_bloque === 'Comisiones').map((k) => k.grupo))];
}

/** Clases de una comisión: sus filas + el teórico y el seminario obligatorios ("I - A"). */
export function clasesDeComision(c: Catedra, comision?: string): Clase[] {
  if (!comision) return c.clases.filter((k) => k.tipo_bloque !== 'Comisiones');
  const propias = c.clases.filter((k) => k.tipo_bloque === 'Comisiones' && k.grupo === comision);
  const oblig = (propias[0]?.obligatorios ?? '').split('-').map((s) => s.trim()).filter(Boolean);
  const extra = c.clases.filter((k) => k.tipo_bloque !== 'Comisiones' && oblig.includes(k.grupo));
  return [...extra, ...propias];
}

export interface ClaseUbicada extends Clase {
  materiaId: string;
  catedraId: number;
  etiqueta: string;
}

export interface Choque {
  a: ClaseUbicada;
  b: ClaseUbicada;
}

export function detectarChoques(clases: ClaseUbicada[]): Choque[] {
  const out: Choque[] = [];
  for (let i = 0; i < clases.length; i++) {
    for (let j = i + 1; j < clases.length; j++) {
      const a = clases[i], b = clases[j];
      if (a.materiaId === b.materiaId || a.dia !== b.dia) continue;
      if (minutos(a.inicio) < minutos(b.fin) && minutos(b.inicio) < minutos(a.fin)) out.push({ a, b });
    }
  }
  return out;
}
