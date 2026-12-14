// Simulador: aplica escenarios sobre una copia del progreso, sin tocar el estado real.
import { finDeCuatri, inicioDeCuatri } from './cuatrimestres';
import type { Motor } from './motor';
import type { ChequeoRequisito, ComisionElegida, Progreso } from './types';

export type ResultadoCursada = 'regular' | 'promocion' | 'desaprobada';

export interface ItemCursada {
  materiaId: string;
  resultado: ResultadoCursada;
  nota?: number | null;
  comision?: ComisionElegida | null;
}

export interface FinalSimulado {
  materiaId: string;
  nota: number;
}

export interface Paso {
  id: string;
  cuatri: string;
  cursar: ItemCursada[];
  finales: FinalSimulado[];
}

export interface Escenario {
  id: string;
  nombre: string;
  creado: string;
  base: Progreso;
  pasos: Paso[];
}

export interface ValidacionPaso {
  pasoId: string;
  cursar: { materiaId: string; ok: boolean; faltan: ChequeoRequisito[]; motivo?: string }[];
  finales: { materiaId: string; ok: boolean; faltan: ChequeoRequisito[]; motivo?: string }[];
  excedeTope: { max: number; usados: number } | null;
}

export function clonar<T>(x: T): T {
  return JSON.parse(JSON.stringify(x));
}

export function nuevoEscenario(nombre: string, base: Progreso): Escenario {
  return { id: crypto.randomUUID(), nombre, creado: new Date().toISOString(), base: clonar(base), pasos: [] };
}

/** Recorre los pasos en orden, valida cada uno contra el estado acumulado y devuelve el progreso proyectado. */
export function aplicarEscenario(motor: Motor, esc: Escenario, hoy = new Date()) {
  const p = clonar(esc.base);
  const validaciones: ValidacionPaso[] = [];
  for (const paso of esc.pasos) {
    const fin = finDeCuatri(paso.cuatri);
    const hoyPaso = new Date(Math.max(hoy.getTime(), new Date(inicioDeCuatri(paso.cuatri) + 'T00:00:00').getTime()));
    const enSimultaneo = new Set(paso.cursar.map((i) => i.materiaId));
    const v: ValidacionPaso = { pasoId: paso.id, cursar: [], finales: [], excedeTope: null };
    const lim = motor.limiteInscripcion(p, hoyPaso, paso.cuatri.endsWith('2C'));
    const usados = paso.cursar.length + lim.adeudados + lim.cursando;
    if (usados > lim.max) v.excedeTope = { max: lim.max, usados };
    for (const it of paso.cursar) {
      const m = motor.materia(it.materiaId);
      const e = motor.estadoEfectivo(p, m.id, hoyPaso);
      if (e === 'aprobada' || e === 'regular') { v.cursar.push({ materiaId: m.id, ok: false, faltan: [], motivo: e === 'aprobada' ? 'Ya está aprobada.' : 'Ya está regularizada.' }); continue; }
      const faltan = motor.chequear(p, m, 'cursar', { hoy: hoyPaso, enSimultaneo }).filter((c) => !c.cumple);
      v.cursar.push({ materiaId: m.id, ok: faltan.length === 0, faltan });
    }
    // Cierre de cursadas (las anuales también se simulan completas dentro del paso, para simplificar).
    for (const it of paso.cursar) {
      const reg = p.materias[it.materiaId] ?? { estado: 'no_cursada' };
      if (it.resultado === 'promocion') p.materias[it.materiaId] = { ...reg, estado: 'aprobada', nota: it.nota ?? 7, promocion: true, fechaAprobacion: fin, cuatrimestre: paso.cuatri, comision: it.comision ?? reg.comision };
      else if (it.resultado === 'regular') p.materias[it.materiaId] = { ...reg, estado: 'regular', fechaRegularidad: fin, cuatrimestre: paso.cuatri, comision: it.comision ?? reg.comision };
      else p.materias[it.materiaId] = { ...reg, estado: 'no_cursada', inscripciones: (reg.inscripciones ?? 0) + 1 };
    }
    for (const f of paso.finales) {
      const m = motor.materia(f.materiaId);
      const e = motor.estadoEfectivo(p, m.id, hoyPaso);
      if (e !== 'regular') { v.finales.push({ materiaId: m.id, ok: false, faltan: [], motivo: e === 'aprobada' ? 'Ya está aprobada.' : e === 'vencida' ? 'Para esta fecha la regularidad ya venció.' : 'No está regularizada.' }); continue; }
      const faltan = motor.chequear(p, m, 'final', { hoy: hoyPaso }).filter((c) => !c.cumple);
      v.finales.push({ materiaId: m.id, ok: faltan.length === 0, faltan });
      const reg = p.materias[m.id]!;
      if (f.nota >= motor.reglas.notas.aprobacion) p.materias[m.id] = { ...reg, estado: 'aprobada', nota: f.nota, fechaAprobacion: fin };
      else p.materias[m.id] = { ...reg, aplazos: [...(reg.aplazos ?? []), f.nota] };
    }
    validaciones.push(v);
  }
  return { progreso: p, validaciones };
}

/** Materias que pasan a estar disponibles (para cursar o rendir) entre dos estados. */
export function nuevasHabilitadas(motor: Motor, antes: Progreso, despues: Progreso, hoy = new Date()) {
  const out: { id: string; para: 'cursar' | 'final' }[] = [];
  for (const m of motor.plan.materias) {
    const a = motor.disponibilidad(antes, m.id, { hoy });
    const d = motor.disponibilidad(despues, m.id, { hoy });
    if (a === 'bloqueada' && d === 'disponible') out.push({ id: m.id, para: 'cursar' });
    if (a !== 'habilitada_final' && d === 'habilitada_final') out.push({ id: m.id, para: 'final' });
  }
  return out;
}
