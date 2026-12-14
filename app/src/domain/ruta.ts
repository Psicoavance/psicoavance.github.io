// Ruta óptima: arma un plan cuatrimestre a cuatrimestre desde el estado actual hasta recibirse.
import { esPrimero, finDeCuatri, proximoCuatri, siguiente } from './cuatrimestres';
import type { Motor } from './motor';
import type { Materia, Progreso, RegistroMateria } from './types';

export type PrioridadRuta = 'rapidez' | 'equilibrio' | 'liviana';

export interface ParametrosRuta {
  maxPorCuatri: number;
  prioridad: PrioridadRuta;
  /** true: los finales se rinden en la mesa siguiente (no se acumulan). false: se acumulan un cuatrimestre y ocupan cupo. */
  finalesAlDia: boolean;
  /** Área de la Práctica Profesional (si no está elegida). */
  areaPractica?: string;
  inicio?: string;
}

export interface CuatriRuta {
  cuatri: string;
  materias: { id: string; parte?: 1 | 2 }[];
  finales: string[];
  carga: number;
}

export interface ResultadoRuta {
  cuatris: CuatriRuta[];
  egreso: string | null;
  sinUbicar: string[];
  electivasElegidas: string[];
  cuellos: { id: string; cadena: number; destraba: number }[];
  progresoFinal: Progreso;
}

/** Profundidad (cuántas correlativas encadenadas tiene detrás) para elegir electivas accesibles. */
function profundidad(motor: Motor, id: string, memo = new Map<string, number>()): number {
  if (memo.has(id)) return memo.get(id)!;
  const m = motor.porId.get(id);
  let d = 0;
  for (const r of m?.correlativas ?? []) for (const x of motor.expandir(r.id)) d = Math.max(d, 1 + profundidad(motor, x, memo));
  memo.set(id, d);
  return d;
}

export function elegirElectivas(motor: Motor, p: Progreso): string[] {
  const cupo = motor.cupoElectivas(p);
  const est = (id: string) => motor.estadoEfectivo(p, id);
  const electivas = motor.plan.materias.filter((m) => m.tipo === 'electiva');
  const tomadas = electivas.filter((m) => est(m.id) !== 'no_cursada' && est(m.id) !== 'vencida');
  const orden = (a: Materia, b: Materia) =>
    Number(!!p.materias[b.id]?.interes) - Number(!!p.materias[a.id]?.interes) || profundidad(motor, a.id) - profundidad(motor, b.id);
  const elegidas = tomadas.map((m) => m.id);
  const completar = (ciclo: 'CFG' | 'CFP' | null, n: number) => {
    const ya = tomadas.filter((m) => !ciclo || m.ciclo === ciclo).length;
    electivas.filter((m) => (!ciclo || m.ciclo === ciclo) && !elegidas.includes(m.id) && m.id !== 'pp-extra')
      .sort(orden).slice(0, Math.max(0, n - ya)).forEach((m) => elegidas.push(m.id));
  };
  if (cupo.sinDistincion) completar(null, cupo.total);
  else { completar('CFG', cupo.CFG); completar('CFP', cupo.CFP); }
  return elegidas;
}

export function calcularRuta(motor: Motor, real: Progreso, par: ParametrosRuta, hoy = new Date()): ResultadoRuta {
  // Copia de trabajo: lo que está cursando y los finales adeudados se asumen aprobados al empezar.
  const p: Progreso = { perfil: { ...real.perfil }, materias: {} };
  for (const [id, r] of Object.entries(real.materias)) {
    const e = motor.estadoEfectivo(real, id, hoy);
    const nuevo: RegistroMateria = { ...r };
    if (e === 'vencida') nuevo.estado = 'no_cursada';
    else if (e === 'cursando' || e === 'regular') nuevo.estado = par.finalesAlDia ? 'aprobada' : 'regular';
    if (nuevo.estado === 'regular') nuevo.fechaRegularidad = null;
    p.materias[id] = nuevo;
  }
  const pp = p.materias['pp'] ?? { estado: 'no_cursada' as const };
  if (!pp.variante) p.materias['pp'] = { ...pp, variante: par.areaPractica ?? 'clinica' };

  const electivas = elegirElectivas(motor, p);
  const objetivo = new Set<string>([
    ...motor.obligatoriasCarrera().map((m) => m.id),
    ...electivas,
    ...motor.plan.materias.filter((m) => (m.tipo === 'requisito' || m.tipo === 'tesis') && motor.aplica(p, m)).map((m) => m.id),
  ]);
  const hecho = (id: string) => p.materias[id]?.estado === 'aprobada' || p.materias[id]?.estado === 'regular';
  const pendientes = () => [...objetivo].filter((id) => !hecho(id) && p.materias[id]?.estado !== 'cursando');

  const cap = par.prioridad === 'liviana' ? Math.max(1, par.maxPorCuatri - 1) : par.maxPorCuatri;
  const maxAnuales = par.prioridad === 'rapidez' ? 3 : 1;
  const puntaje = (m: Materia) => {
    const base = motor.caminoCritico(m.id) * 10 + motor.desbloqueaTotal(m.id).size;
    // Las electivas y el idioma van después de las que traban cadenas largas.
    const pen = m.tipo === 'electiva' ? 5 : m.tipo === 'requisito' ? 8 : 0;
    return base - pen;
  };

  const cuatris: CuatriRuta[] = [];
  let c = par.inicio ?? proximoCuatri(hoy);
  let anualesEnCurso: string[] = [];
  let finalesPend: string[] = [];
  for (let vuelta = 0; vuelta < 30 && (pendientes().length || anualesEnCurso.length || finalesPend.length); vuelta++) {
    const cur: CuatriRuta = { cuatri: c, materias: anualesEnCurso.map((id) => ({ id, parte: 2 as const })), finales: [], carga: 0 };
    // Finales acumulados del cuatrimestre anterior: se rinden ahora y ocupan cupo de inscripción.
    cur.finales = finalesPend;
    for (const id of finalesPend) p.materias[id] = { ...p.materias[id], estado: 'aprobada' };
    const ocupados = anualesEnCurso.length + (par.finalesAlDia ? 0 : finalesPend.length);
    finalesPend = [];
    let libres = cap - ocupados;
    const elegidas: string[] = [];
    const candidatos = pendientes().map((id) => motor.materia(id)).sort((a, b) => puntaje(b) - puntaje(a));
    const tesis = candidatos.find((m) => m.tipo === 'tesis');
    for (const pasada of [0, 1]) {
      for (const m of candidatos) {
        if (libres <= 0 || elegidas.includes(m.id) || m.tipo === 'tesis') continue;
        if (m.anual && (!esPrimero(c) || elegidas.filter((x) => motor.materia(x).anual).length + anualesEnCurso.length >= maxAnuales)) continue;
        const enSimultaneo = pasada === 1 ? new Set(elegidas) : undefined;
        if (!motor.puedeCursar(p, m, { hoy, enSimultaneo })) continue;
        elegidas.push(m.id);
        libres--;
      }
    }
    if (!elegidas.length && tesis && motor.puedeCursar(p, tesis, { hoy }) && !anualesEnCurso.length) elegidas.push(tesis.id);
    cur.materias.push(...elegidas.map((id) => ({ id, parte: motor.materia(id).anual ? (1 as const) : undefined })));
    cur.carga = cur.materias.length + (par.finalesAlDia ? 0 : cur.finales.length);
    // Cierre del cuatrimestre.
    const terminan = [...anualesEnCurso, ...elegidas.filter((id) => !motor.materia(id).anual)];
    for (const id of terminan) {
      if (par.finalesAlDia) p.materias[id] = { ...p.materias[id], estado: 'aprobada', fechaAprobacion: finDeCuatri(c) };
      else { p.materias[id] = { ...p.materias[id], estado: 'regular', fechaRegularidad: null }; finalesPend.push(id); }
    }
    for (const id of elegidas.filter((x) => motor.materia(x).anual)) p.materias[id] = { ...p.materias[id], estado: 'cursando' };
    anualesEnCurso = elegidas.filter((id) => motor.materia(id).anual);
    if (cur.materias.length || cur.finales.length) cuatris.push(cur);
    c = siguiente(c);
    if (!elegidas.length && !anualesEnCurso.length && !finalesPend.length && pendientes().length) break; // trabado
  }
  const sinUbicar = pendientes();
  const pendReal = [...objetivo].filter((id) => motor.disponibilidad(real, id, { hoy }) !== 'aprobada');
  const cuellos = pendReal.filter((id) => motor.materia(id).tipo !== 'electiva')
    .map((id) => ({ id, cadena: motor.caminoCritico(id), destraba: [...motor.desbloqueaTotal(id)].filter((x) => objetivo.has(x)).length }))
    .filter((x) => x.destraba > 0)
    .sort((a, b) => b.cadena - a.cadena || b.destraba - a.destraba)
    .slice(0, 6);
  return { cuatris, egreso: sinUbicar.length ? null : cuatris.at(-1)?.cuatri ?? null, sinUbicar, electivasElegidas: electivas, cuellos, progresoFinal: p };
}
