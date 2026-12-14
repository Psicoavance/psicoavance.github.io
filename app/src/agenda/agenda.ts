// Agenda: eventos propios y de grupos compartidos con compañeros.
// Lógica pura (sin React ni almacenamiento) para poder probarla.

export type TipoEvento = 'parcial' | 'final' | 'tp' | 'otro';

export interface Evento {
  id: string;
  agenda: string;        // 'propia' o el id de un grupo
  tipo: TipoEvento;
  titulo: string;        // vacío = se arma con tipo + materia
  materiaId?: string;
  fecha: string;         // YYYY-MM-DD
  hora?: string;         // HH:MM
  nota?: string;
  autor?: string;
  actualizado: string;   // ISO, decide qué versión gana al fusionar
  borrado?: boolean;     // en grupos se conserva para que el borrado viaje a los demás
}

export interface Grupo {
  id: string;
  nombre: string;
  unido: string;         // ISO
}

export interface Agenda {
  grupos: Grupo[];
  eventos: Evento[];
  avisosDelSistema?: boolean;
  /** Ids de eventos de grupos que falta subir al servidor. */
  pendientes?: string[];
  /** Por grupo: último "recibido" del servidor ya traído. */
  sync?: Record<string, string>;
  ultimaSync?: string;
  errorSync?: string | null;
  ultimoAvisoSistema?: string; // YYYY-MM-DD
}

export const AGENDA_VACIA: Agenda = { grupos: [], eventos: [] };
export const PROPIA = 'propia';

export const TIPOS: [TipoEvento, string][] = [
  ['parcial', 'Parcial'], ['final', 'Final'], ['tp', 'Entrega de TP'], ['otro', 'Otro'],
];
export const nombreTipo = (t: TipoEvento) => TIPOS.find(([k]) => k === t)?.[1] ?? t;

export type Semaforo = 'rojo' | 'amarillo' | 'verde' | 'pasado';

/** Fecha local de hoy en YYYY-MM-DD (no UTC). */
export function hoyLocal(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function aDia(f: string): number {
  const [y, m, d] = f.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

export const diasFaltan = (fecha: string, hoy = hoyLocal()) => aDia(fecha) - aDia(hoy);

/** Rojo: 3 días o menos. Amarillo: 4 a 7. Verde: más de una semana. */
export function semaforo(dias: number): Semaforo {
  if (dias < 0) return 'pasado';
  if (dias <= 3) return 'rojo';
  if (dias <= 7) return 'amarillo';
  return 'verde';
}

export function textoFaltan(dias: number): string {
  if (dias < -1) return `Hace ${-dias} días`;
  if (dias === -1) return 'Ayer';
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  return `Faltan ${dias} días`;
}

export const visibles = (a: Agenda) => a.eventos.filter((e) => !e.borrado);

export function ordenar(ev: Evento[]): Evento[] {
  return [...ev].sort((a, b) => (a.fecha + (a.hora ?? '99')).localeCompare(b.fecha + (b.hora ?? '99')));
}

export function proximos(a: Agenda, hoy = hoyLocal(), hastaDias = 7): Evento[] {
  return ordenar(visibles(a).filter((e) => { const d = diasFaltan(e.fecha, hoy); return d >= 0 && d <= hastaDias; }));
}

export function nuevoId(): string {
  const r = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return r.replace(/-/g, '').slice(0, 16);
}

/** Une dos listas de eventos: por id, gana la versión con `actualizado` más nuevo. */
export function fusionar(actuales: Evento[], entrantes: Evento[]): { eventos: Evento[]; nuevos: number; cambiados: number } {
  const m = new Map(actuales.map((e) => [e.id, e]));
  let nuevos = 0, cambiados = 0;
  for (const e of entrantes) {
    const ya = m.get(e.id);
    if (!ya) { m.set(e.id, e); if (!e.borrado) nuevos++; }
    else if (e.actualizado > ya.actualizado) { m.set(e.id, e); cambiados++; }
  }
  return { eventos: [...m.values()], nuevos, cambiados };
}

// ---------- Compartir sin servidor: paquete en un código / link ----------
export interface Paquete { v: 1; grupo: { id: string; nombre: string }; eventos: Evento[] }

const PREFIJO = 'PSICOAGENDA:';

function aBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function deBase64Url(s: string): string {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Con servidor, el link lleva solo el grupo (los eventos se bajan); sin servidor, lleva también los eventos. */
export function codificar(grupo: Grupo, eventos: Evento[], conEventos = true): string {
  const p: Paquete = { v: 1, grupo: { id: grupo.id, nombre: grupo.nombre }, eventos: conEventos ? eventos.filter((e) => e.agenda === grupo.id) : [] };
  return PREFIJO + aBase64Url(JSON.stringify(p));
}

/** Acepta el código solo, un link con #unirse=..., o un mensaje de WhatsApp que lo contenga. */
export function decodificar(texto: string): Paquete {
  const m = texto.match(/PSICOAGENDA:([A-Za-z0-9_-]+)/) ?? texto.match(/unirse=([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('No encontré un código de agenda en el texto.');
  let p: Paquete;
  try { p = JSON.parse(deBase64Url(m[1])); } catch { throw new Error('El código está incompleto o dañado. Pedí que te lo reenvíen.'); }
  if (p?.v !== 1 || !p.grupo?.id || !Array.isArray(p.eventos)) throw new Error('El código no es de una agenda de esta app.');
  const eventos = p.eventos
    .filter((e) => e && typeof e.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.fecha))
    .map((e) => ({ ...e, agenda: p.grupo.id, titulo: String(e.titulo ?? '').slice(0, 120), nota: e.nota ? String(e.nota).slice(0, 500) : undefined }));
  return { v: 1, grupo: { id: String(p.grupo.id).slice(0, 40), nombre: String(p.grupo.nombre ?? 'Grupo').slice(0, 60) }, eventos };
}
