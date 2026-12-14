import { clasesDeComision, type ClaseUbicada } from '../horarios/comisiones';
import type { Catedra, HorariosData } from '../horarios/tipos';
import { motor, vincular } from '../state';
import type { Progreso } from '../domain/types';

const cache = new WeakMap<HorariosData, Map<string, Catedra[]>>();

export function catedrasPorMateria(h: HorariosData | null): Map<string, Catedra[]> {
  if (!h) return new Map();
  const c = cache.get(h);
  if (c) return c;
  const m = new Map<string, Catedra[]>();
  for (const cat of h.catedras) {
    const id = vincular(cat.materia);
    if (!id) continue;
    if (!m.has(id)) m.set(id, []);
    m.get(id)!.push(cat);
  }
  cache.set(h, m);
  return m;
}

export function catedraPorId(h: HorariosData | null, id: number): Catedra | undefined {
  return h?.catedras.find((c) => c.id === id);
}

export const PALETA = ['#8a1a5b', '#1d63a8', '#0b7a78', '#9a5b00', '#6a3fa0', '#b3261e', '#3d6b2a', '#5b4a8a', '#a8326e', '#2c5d7c'];

/** Clases de las comisiones elegidas en un progreso (las que cursa o le interesan). */
export function clasesElegidas(h: HorariosData | null, p: Progreso, filtro?: (id: string) => boolean): ClaseUbicada[] {
  const out: ClaseUbicada[] = [];
  for (const [id, r] of Object.entries(p.materias)) {
    if (!r.comision || (filtro && !filtro(id))) continue;
    const cat = catedraPorId(h, r.comision.catedraId);
    if (!cat) continue;
    const m = motor.porId.get(id);
    for (const k of clasesDeComision(cat, r.comision.comision)) out.push({ ...k, materiaId: id, catedraId: cat.id, etiqueta: `${m?.abrev ?? cat.materia} · ${cat.catedra.split('–')[0].trim()}${r.comision.comision ? ` · Com. ${r.comision.comision}` : ''}` });
  }
  return out;
}
