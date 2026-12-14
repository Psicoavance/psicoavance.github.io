// Adaptadores: convierten JSON, CSV o el HTML de academica.psi.uba.ar al formato HorariosData.
import type { Catedra, Clase, Formato, HorariosData } from './tipos';
import { normDia } from './tipos';

const DIAS_VALIDOS = new Set(['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']);
const limpiar = (s: string | null | undefined) => (s ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

export function detectarFormato(texto: string, contentType = ''): Formato {
  const ct = contentType.toLowerCase();
  if (ct.includes('json')) return 'json';
  if (ct.includes('csv')) return 'csv';
  if (ct.includes('html')) return 'html';
  const t = texto.trimStart();
  if (t.startsWith('{') || t.startsWith('[')) return 'json';
  if (t.startsWith('<')) return 'html';
  return 'csv';
}

export function parsear(texto: string, formato: Formato): HorariosData {
  if (formato === 'json') return desdeJSON(JSON.parse(texto));
  if (formato === 'csv') return desdeFilas(parseCSV(texto));
  return desdeHTML(texto);
}

// ---------- JSON ----------
export function desdeJSON(x: unknown): HorariosData {
  if (Array.isArray(x)) return desdeFilas(x as Record<string, string>[]);
  const o = x as Partial<HorariosData> & { rows?: Record<string, string>[] };
  if (Array.isArray(o.catedras)) {
    return {
      version: o.version, periodo: o.periodo ?? null, fuente: o.fuente, obtenido: o.obtenido, cambios: o.cambios,
      catedras: o.catedras.map((c) => ({ ...c, id: Number(c.id), clases: (c.clases ?? []).map((k) => ({ ...k, dia: normDia(k.dia) })) })),
    };
  }
  if (Array.isArray(o.rows)) return desdeFilas(o.rows);
  throw new Error('El JSON no tiene "catedras" ni es una lista de filas.');
}

// ---------- CSV ----------
/** CSV con encabezado. Separador: coma, punto y coma o tabulación (el más frecuente en la primera línea). */
export function parseCSV(texto: string): Record<string, string>[] {
  const primera = texto.split(/\r?\n/, 1)[0] ?? '';
  const sep = [',', ';', '\t'].sort((a, b) => primera.split(b).length - primera.split(a).length)[0];
  const filas: string[][] = [];
  let campo = '', fila: string[] = [], comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') comillas = false;
      else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) { fila.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((c) => c !== '')) filas.push(fila);
      fila = [];
    } else campo += ch;
  }
  fila.push(campo);
  if (fila.some((c) => c !== '')) filas.push(fila);
  const [enc, ...resto] = filas;
  const claves = (enc ?? []).map((h) => normDia(h).replace(/\s+/g, '_'));
  return resto.map((f) => Object.fromEntries(claves.map((k, i) => [k, (f[i] ?? '').trim()])));
}

/**
 * Filas planas → cátedras. Columnas reconocidas (con o sin acento):
 * catedra_id, materia, catedra, bloque|tipo_bloque, grupo|comision, dia, inicio, fin, tipo, profesor, vacantes, obligatorios, aula, observaciones, periodo.
 */
export function desdeFilas(filas: Record<string, string>[]): HorariosData {
  const porId = new Map<string, Catedra>();
  let periodo: string | null = null;
  let auto = 100000;
  for (const f of filas) {
    const g = (...ks: string[]) => ks.map((k) => f[k]).find((v) => v !== undefined && v !== '') ?? '';
    const materia = g('materia', 'asignatura');
    const catNombre = g('catedra', 'catedra_nombre', 'titular');
    const clave = g('catedra_id', 'id_catedra', 'id') || `${materia}|${catNombre}`;
    if (!porId.has(clave)) {
      const id = Number(g('catedra_id', 'id_catedra', 'id')) || auto++;
      porId.set(clave, { id, materia, catedra: catNombre, periodo: g('periodo') || null, clases: [] });
    }
    periodo = periodo ?? (g('periodo') || null);
    const dia = normDia(g('dia'));
    if (!DIAS_VALIDOS.has(dia)) continue;
    porId.get(clave)!.clases.push({
      tipo_bloque: g('bloque', 'tipo_bloque') || 'Comisiones', grupo: g('grupo', 'comision'), dia,
      inicio: g('inicio', 'desde'), fin: g('fin', 'hasta'), tipo: g('tipo'), profesor: g('profesor', 'docente'),
      vacantes: g('vacantes', 'cupo'), obligatorios: g('obligatorios'), aula: g('aula', 'sede'), observaciones: g('observaciones', 'modalidad'),
    });
  }
  return { periodo, catedras: [...porId.values()], obtenido: new Date().toISOString() };
}

// ---------- HTML (academica.psi.uba.ar) ----------
/** Entiende Ver154_.php (horarios de una cátedra) y Ope154_.php (listado, sin horarios). Misma lógica que scraper.py. */
export function desdeHTML(html: string): HorariosData {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tablas = [...doc.querySelectorAll('table.table_tabs')];
  if (tablas.length) {
    const head = limpiar(doc.querySelector('td.option1')?.textContent);
    const periodo = head.match(/(\d{4}\/\d)/)?.[1] ?? null;
    const id = Number(head.match(/(?:c[aá]tedra|tedra)\s+(\d+)/i)?.[1] ?? 0);
    const materia = head.match(/Materia\s*\(\s*\d+\s*-\s*([^)]+)\)/)?.[1]?.trim() ?? '';
    const catedra = head.match(/(?:c[aá]tedra|tedra)\s+\d+\s*-\s*([^*]+)\*/i)?.[1]?.trim() ?? '';
    const clases: Clase[] = [];
    for (const t of tablas) {
      const ths = [...t.querySelectorAll('th')].map((x) => limpiar(x.textContent));
      if (ths.length < 10 || ths[1] !== 'Dia') continue;
      let grupo = '';
      for (const tr of t.querySelectorAll('tr')) {
        const c = [...tr.querySelectorAll('td')].map((x) => limpiar(x.textContent));
        if (c.length < 10 || !DIAS_VALIDOS.has(normDia(c[1]))) continue;
        grupo = c[0] || grupo;
        clases.push({ tipo_bloque: ths[0], grupo, dia: normDia(c[1]), inicio: c[2], fin: c[3], tipo: c[4], profesor: c[5], vacantes: c[6], obligatorios: c[7], aula: c[8], observaciones: c[9] });
      }
    }
    return { periodo, catedras: [{ id, materia, catedra, periodo, clases }], obtenido: new Date().toISOString() };
  }
  const texto = doc.body?.textContent ?? '';
  const m = texto.match(/Horarios a cursos\s*(\d{4})\s*\/\s*(\d)/);
  const periodo = m ? `${m[1]}/${m[2]}` : null;
  const div = doc.getElementById('PS') ?? doc.body;
  const catedras: Catedra[] = [];
  for (const a of div.querySelectorAll('a[href*="catedra="]')) {
    const tds = [...(a.closest('tr')?.querySelectorAll('td') ?? [])];
    if (tds.length < 3) continue;
    const id = Number((a.getAttribute('href') ?? '').match(/catedra=(\d+)/)?.[1]);
    if (!catedras.some((c) => c.id === id)) catedras.push({ id, materia: limpiar(tds[1].textContent), catedra: limpiar(tds[2].textContent), periodo, clases: [] });
  }
  if (!catedras.length) throw new Error('No reconozco este HTML: no tiene tablas de horarios ni listado de cátedras.');
  return { periodo, catedras, obtenido: new Date().toISOString() };
}
