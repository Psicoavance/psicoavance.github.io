// Importador de estado académico: interpreta texto pegado (historia académica, certificado analítico,
// planilla) y propone el estado de cada materia. No escribe nada: la UI muestra una vista previa.
import type { Motor } from './motor';
import type { EstadoMateria } from './types';

export interface FilaImportada {
  linea: string;
  materiaId: string | null;
  estado: EstadoMateria | null;
  nota: number | null;
  fecha: string | null;
  aplazos: number[];
  /** 'alta' si el nombre coincide completo; 'media' si fue por alias o parcial. */
  confianza: 'alta' | 'media' | 'baja';
}

const PALABRAS: Record<string, number> = { cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };

export function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9/.,:-]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const soloLetras = (s: string) => norm(s).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();

interface Clave { id: string; texto: string; peso: number }

function claves(motor: Motor): Clave[] {
  const out: Clave[] = [];
  for (const m of motor.plan.materias) {
    const add = (t: string, peso: number) => { const k = soloLetras(t); if (k.length >= 5) out.push({ id: m.id, texto: k, peso }); };
    add(m.nombre, 3);
    add(m.nombre.replace(/\(.*?\)/g, ''), 3);
    for (const a of m.alias ?? []) add(a, 2);
    if (m.abrev !== m.nombre && !m.abrev.includes('.')) add(m.abrev, 1);
  }
  // Variantes frecuentes en certificados.
  const extra: [string, string][] = [
    ['introduccion al pensamiento cientifico', 'cbc-ipc'], ['pensamiento cientifico', 'cbc-ipc'],
    ['sociedad y estado', 'cbc-ice'], ['conocimiento de la sociedad y el estado', 'cbc-ice'],
    ['matematica', 'cbc-mat'], ['biologia', 'cbc-bio'], ['semiologia', 'cbc-sem'],
    ['psicoanalisis freud', 'freud'], ['freud', 'freud'],
    ['psicologia evolutiva ninez', 'ninez'], ['psicologia evolutiva adolescencia', 'adol'],
    ['desarrollo ninez', 'ninez'], ['desarrollo adolescencia', 'adol'],
    ['salud publica', 'spsm'], ['grupos', 'grupos'],
    ['etica', 'etica'], ['psicologia institucional', 'org'],
    ['exploracion y diagnostico psicologico modulo i', 'tyt1'], ['exploracion y diagnostico psicologico modulo ii', 'tyt2'],
    ['modulo i', 'tyt1'], ['modulo ii', 'tyt2'], ['psicometricas', 'tyt1'], ['proyectivas', 'tyt2'],
    ['clinica psicologica y psicoterapias i', 'clin1'], ['clinica psicologica y psicoterapias ii', 'clin2'],
    ['clinica de adultos', 'clin1'], ['clinica de ninos y adolescentes', 'clin2'],
    ['practica profesional', 'pp'], ['idioma modulo i', 'idioma1'], ['idioma modulo ii', 'idioma2'],
    ['ingles i', 'idioma1'], ['ingles ii', 'idioma2'], ['frances i', 'idioma1'], ['frances ii', 'idioma2'],
    ['tesis', 'tesis'],
  ];
  for (const [t, id] of extra) if (motor.porId.has(id)) out.push({ id, texto: t, peso: 0 });
  // Más largas primero: "psicopatologia infanto juvenil" antes que "psicopatologia".
  return out.sort((a, b) => b.texto.length - a.texto.length || b.peso - a.peso);
}

function buscarMateria(linea: string, ks: Clave[]): { id: string; confianza: FilaImportada['confianza']; resto: string } | null {
  const l = ' ' + soloLetras(linea) + ' ';
  for (const k of ks) {
    const i = l.indexOf(' ' + k.texto + ' ');
    if (i >= 0) {
      // Evita que "modulo i" coincida dentro de "modulo ii".
      return { id: k.id, confianza: k.peso >= 2 ? 'alta' : k.peso === 1 ? 'media' : 'media', resto: l.slice(0, i) + l.slice(i + k.texto.length + 1) };
    }
  }
  return null;
}

function fecha(linea: string): string | null {
  const a = linea.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (a) {
    const y = a[3].length === 2 ? `20${a[3]}` : a[3];
    return `${y}-${a[2].padStart(2, '0')}-${a[1].padStart(2, '0')}`;
  }
  const b = linea.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  return b ? `${b[1]}-${b[2]}-${b[3]}` : null;
}

function nota(linea: string): number | null {
  const sinFechas = linea.replace(/\b\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ' ').replace(/\b(19|20)\d{2}\b/g, ' ');
  const pal = norm(sinFechas).match(/\b(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/g);
  // Números sueltos de 0 a 10 (admite 7,50 o 7.5). Se toma el último: suele ser la nota.
  const nums = [...sinFechas.matchAll(/(?<![\d/.,-])(10|\d)(?:[.,](\d{1,2}))?(?![\d/])/g)].map((m) => Number(`${m[1]}.${m[2] ?? 0}`));
  if (nums.length) return nums[nums.length - 1];
  if (pal?.length) return PALABRAS[pal[pal.length - 1]];
  return null;
}

function estadoDe(linea: string, n: number | null): { estado: EstadoMateria | null; aplazo: boolean } {
  const l = norm(linea);
  if (/(insuficiente|desaprob|reprob|aplaz)/.test(l)) return { estado: null, aplazo: true };
  if (/(aprob|promoci|equivalenc|acreditad)/.test(l)) return { estado: 'aprobada', aplazo: false };
  if (/\b(regular|regularizad|firmad)/.test(l)) return { estado: 'regular', aplazo: false };
  if (/(cursando|en curso|inscript|inscrip)/.test(l)) return { estado: 'cursando', aplazo: false };
  if (/(libre|ausente|abandon)/.test(l)) return { estado: null, aplazo: false };
  if (n != null) return n >= 4 ? { estado: 'aprobada', aplazo: false } : { estado: null, aplazo: true };
  return { estado: null, aplazo: false };
}

/** Texto plano (una materia por línea). Para HTML o PDF, extraer el texto antes. */
export function interpretarTexto(texto: string, motor: Motor): { filas: FilaImportada[]; sinReconocer: string[] } {
  const ks = claves(motor);
  const porMateria = new Map<string, FilaImportada>();
  const sinReconocer: string[] = [];
  for (const cruda of texto.split(/\r?\n/)) {
    const linea = cruda.replace(/\t/g, ' ').replace(/[;|]/g, ' ').trim();
    if (linea.length < 4) continue;
    const hit = buscarMateria(linea, ks);
    if (!hit) {
      if (/[a-z]{4}/i.test(linea) && /\d/.test(linea)) sinReconocer.push(linea);
      continue;
    }
    const n = nota(linea);
    const f = fecha(linea);
    const { estado, aplazo } = estadoDe(linea, n);
    const prev = porMateria.get(hit.id);
    const fila: FilaImportada = prev ?? { linea, materiaId: hit.id, estado: null, nota: null, fecha: null, aplazos: [], confianza: hit.confianza };
    if (aplazo && n != null && n < 4) fila.aplazos.push(n);
    const rango: Record<string, number> = { cursando: 1, regular: 2, aprobada: 3 };
    if (estado && (!fila.estado || rango[estado] >= rango[fila.estado])) {
      fila.estado = estado;
      if (estado === 'aprobada' && n != null && n >= 4) fila.nota = n;
      if (f) fila.fecha = f;
    }
    if (prev) fila.linea = prev.linea + ' ⏎ ' + linea;
    porMateria.set(hit.id, fila);
  }
  // Una materia con solo aplazos queda como regular (se rindió el final, así que estaba regularizada).
  for (const f of porMateria.values()) if (!f.estado && f.aplazos.length) f.estado = 'regular';
  const orden = new Map(motor.plan.materias.map((m, i) => [m.id, i]));
  const filas = [...porMateria.values()].filter((f) => f.estado || f.aplazos.length).sort((a, b) => (orden.get(a.materiaId!) ?? 0) - (orden.get(b.materiaId!) ?? 0));
  return { filas, sinReconocer };
}
