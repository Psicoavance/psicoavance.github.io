// Puerto a TypeScript de scraper-horarios/cambios.py: compara dos versiones y lista los cambios.
import type { Cambio, Catedra, Clase, HorariosData } from './tipos';

const CAMPOS = ['dia', 'inicio', 'fin', 'tipo', 'profesor', 'aula', 'observaciones', 'obligatorios'] as const;
const ETIQUETA: Record<string, string> = { 'Teóricos': 'Teórico', Seminarios: 'Seminario', Comisiones: 'Comisión' };
type Fila = Record<(typeof CAMPOS)[number], string>;

function grupos(c: Catedra): Map<string, Fila[]> {
  const out = new Map<string, Fila[]>();
  for (const k of c.clases) {
    const clave = `${k.tipo_bloque}|${k.grupo}`;
    const fila = Object.fromEntries(CAMPOS.map((f) => [f, (k as unknown as Record<string, string>)[f] ?? ''])) as Fila;
    if (!out.has(clave)) out.set(clave, []);
    out.get(clave)!.push(fila);
  }
  for (const f of out.values()) f.sort((a, b) => (a.dia + a.inicio + a.tipo).localeCompare(b.dia + b.inicio + b.tipo));
  return out;
}

const fmt = (filas: Partial<Clase>[]) => filas.map((f) => `${f.dia} ${f.inicio}-${f.fin}${f.aula ? ` (aula ${f.aula})` : ''}`).join(', ');

function detalle(antes: Fila[], despues: Fila[]): string {
  const porDia = (fs: Fila[]) => { const d = new Map<string, Fila>(); for (const f of fs) { const k = `${f.dia}|${f.tipo}`; if (!d.has(k)) d.set(k, f); } return d; };
  const a = porDia(antes), n = porDia(despues);
  const partes: string[] = [];
  for (const k of [...new Set([...a.keys(), ...n.keys()])].sort()) {
    const fa = a.get(k), fn = n.get(k);
    if (!fa) partes.push(`se agrega ${fmt([fn!])}`);
    else if (!fn) partes.push(`se quita ${fmt([fa])}`);
    else if (JSON.stringify(fa) !== JSON.stringify(fn)) {
      const cs: string[] = [];
      if (fa.inicio !== fn.inicio || fa.fin !== fn.fin) cs.push(`${fa.inicio}-${fa.fin} → ${fn.inicio}-${fn.fin}`);
      for (const campo of ['aula', 'profesor', 'observaciones', 'obligatorios'] as const) if (fa[campo] !== fn[campo]) cs.push(`${campo} ${fa[campo] || '—'} → ${fn[campo] || '—'}`);
      partes.push(`${fa.dia}: ${cs.join(', ')}`);
    }
  }
  return partes.join('; ');
}

/** Si cambió el período devuelve [] (es otra oferta: la app lo trata como aviso general). */
export function comparar(anterior: HorariosData, nuevo: HorariosData): Cambio[] {
  if (anterior.periodo !== nuevo.periodo) return [];
  const viejas = new Map(anterior.catedras.map((c) => [c.id, c]));
  const nuevas = new Map(nuevo.catedras.map((c) => [c.id, c]));
  const res: Cambio[] = [];
  for (const id of [...nuevas.keys()].filter((x) => !viejas.has(x)).sort((a, b) => a - b)) res.push({ tipo: 'catedra_nueva', catedra_id: id, materia: nuevas.get(id)!.materia, detalle: nuevas.get(id)!.catedra });
  for (const id of [...viejas.keys()].filter((x) => !nuevas.has(x)).sort((a, b) => a - b)) res.push({ tipo: 'catedra_eliminada', catedra_id: id, materia: viejas.get(id)!.materia, detalle: viejas.get(id)!.catedra });
  for (const id of [...viejas.keys()].filter((x) => nuevas.has(x)).sort((a, b) => a - b)) {
    const ga = grupos(viejas.get(id)!), gn = grupos(nuevas.get(id)!);
    const materia = nuevas.get(id)!.materia;
    for (const k of [...new Set([...ga.keys(), ...gn.keys()])].sort()) {
      const a = ga.get(k), n = gn.get(k);
      if (JSON.stringify(a) === JSON.stringify(n)) continue;
      const [bloque, grupo] = k.split('|');
      if (!a) res.push({ tipo: 'grupo_nuevo', catedra_id: id, materia, bloque, grupo, antes: null, despues: n, detalle: fmt(n!) });
      else if (!n) res.push({ tipo: 'grupo_eliminado', catedra_id: id, materia, bloque, grupo, antes: a, despues: null, detalle: fmt(a) });
      else res.push({ tipo: 'grupo_modificado', catedra_id: id, materia, bloque, grupo, antes: a, despues: n, detalle: detalle(a, n) });
    }
  }
  return res.map((c) => ({ ...c, mensaje: mensaje(c) }));
}

export function mensaje(c: Cambio): string {
  const quien = `${ETIQUETA[c.bloque ?? ''] ?? c.bloque ?? ''} ${c.grupo ?? ''}`.trim();
  switch (c.tipo) {
    case 'grupo_modificado': return `${c.materia} (cát. ${c.catedra_id}) – ${quien}: ${c.detalle}`;
    case 'grupo_nuevo': return `${c.materia} (cát. ${c.catedra_id}) – nuevo ${quien}: ${c.detalle}`;
    case 'grupo_eliminado': return `${c.materia} (cát. ${c.catedra_id}) – se eliminó ${quien}`;
    case 'catedra_nueva': return `Nueva cátedra con horarios: ${c.materia} (${c.detalle})`;
    default: return `Ya no figura la cátedra ${c.catedra_id} de ${c.materia}`;
  }
}

/** Solo los cambios que afectan lo que sigue el estudiante (materias o cátedras). */
export function filtrarSeguidos(cambios: Cambio[], catedrasSeguidas: Set<number>, materiasSeguidas: Set<string>, materiaDeCatedra: (c: Cambio) => string | null): Cambio[] {
  return cambios.filter((c) => catedrasSeguidas.has(c.catedra_id) || (materiaDeCatedra(c) !== null && materiasSeguidas.has(materiaDeCatedra(c)!)));
}
