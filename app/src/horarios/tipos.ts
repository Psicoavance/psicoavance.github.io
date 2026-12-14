// Mismo formato que genera scraper-horarios/scraper.py.
export type Bloque = 'Teóricos' | 'Seminarios' | 'Comisiones' | string;

export interface Clase {
  tipo_bloque: Bloque;
  grupo: string;
  dia: string;
  inicio: string;
  fin: string;
  tipo: string;
  profesor: string;
  vacantes: string;
  obligatorios: string;
  aula: string;
  observaciones: string;
}

export interface Catedra {
  id: number;
  materia: string;
  catedra: string;
  carrera?: string | null;
  ciclo?: string | null;
  periodo?: string | null;
  clases: Clase[];
}

export interface Cambio {
  tipo: 'catedra_nueva' | 'catedra_eliminada' | 'grupo_nuevo' | 'grupo_eliminado' | 'grupo_modificado';
  catedra_id: number;
  materia: string;
  bloque?: string | null;
  grupo?: string | null;
  antes?: Partial<Clase>[] | null;
  despues?: Partial<Clase>[] | null;
  detalle: string;
  mensaje?: string;
}

export interface HorariosData {
  /** Número creciente que publica el servidor. Si falta, se usa la fecha de obtención. */
  version?: number | string;
  periodo: string | null;
  fuente?: string;
  obtenido?: string;
  catedras: Catedra[];
  /** Cambios respecto de la versión anterior (opcional: si no vienen, la app los calcula). */
  cambios?: Cambio[];
}

export type Formato = 'json' | 'csv' | 'html';

export const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const;
export const DIAS_CORTOS: Record<string, string> = { lunes: 'Lun', martes: 'Mar', miercoles: 'Mié', jueves: 'Jue', viernes: 'Vie', sabado: 'Sáb' };

export function normDia(d: string): string {
  return d.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

export function minutos(h: string): number {
  const [a, b] = h.trim().split(':').map(Number);
  return a * 60 + (b || 0);
}

export function turno(h: string): 'mañana' | 'tarde' | 'noche' {
  const m = minutos(h);
  if (m < 13 * 60) return 'mañana';
  if (m < 18 * 60) return 'tarde';
  return 'noche';
}
