// Estado global de la app: progreso real, escenarios, configuración y horarios instalados.
import { useSyncExternalStore } from 'react';
import planJson from './data/plan-1985.json';
import reglasJson from './data/reglas.json';
import { Motor } from './domain/motor';
import type { Escenario } from './domain/simulador';
import type { Perfil, Plan, Progreso, RegistroMateria, Reglas } from './domain/types';
import { comparar } from './horarios/cambios';
import { crearVinculador } from './horarios/comisiones';
import { descargarHorarios, URL_DEMO, URL_OFICIAL, versionDe } from './horarios/conector';
import type { Cambio, Formato, HorariosData } from './horarios/tipos';
import { almacen, CLAVES } from './storage/db';

export const motor = new Motor(planJson as unknown as Plan, reglasJson as unknown as Reglas);
export const vincular = crearVinculador(motor.plan);

export interface Config {
  urlHorarios: string;
  formato: Formato | 'auto';
  catedrasSeguidas: number[];
  /** true si el estudiante eligió la fuente a mano (si no, se usa la oficial). */
  fuenteManual?: boolean;
}

export interface EstadoHorarios {
  instalados: HorariosData | null;
  instaladoEn: string | null;
  /** Versión nueva descargada que el estudiante todavía no instaló. */
  pendiente: HorariosData | null;
  /** Cambios de la versión pendiente que afectan lo que sigue. */
  cambiosPendientes: Cambio[];
  /** Período nuevo: aviso general. */
  periodoNuevo: boolean;
  /** "Ahora no": el aviso queda plegado arriba para instalar más tarde. */
  plegado: boolean;
  /** Lo que cambió en la última instalación (para marcar "nuevo"). */
  novedades: Cambio[];
  ultimaConsulta: string | null;
  error: string | null;
  cargando: boolean;
}

import { SERVIDOR_AGENDA } from './agenda/servidor';
import { URLS_HORARIOS_VIEJAS } from './sitio';
import { sincronizable, subir, traer } from './agenda/sync';
import { AGENDA_VACIA, codificar, hoyLocal, decodificar, fusionar, nuevoId, PROPIA, type Agenda, type Evento, type Grupo } from './agenda/agenda';

export interface EstadoCuenta {
  email: string | null;
  usuario: string | null;
  /** Última vez que el alumno cambió algo en este dispositivo (decide quién gana con la nube). */
  modificado: string | null;
  ultimaNube: string | null;
  errorNube: string | null;
}

export interface Estado {
  listo: boolean;
  progreso: Progreso;
  escenarios: Escenario[];
  config: Config;
  horarios: EstadoHorarios;
  agenda: Agenda;
  cuenta: EstadoCuenta;
}

const PERFIL_INICIAL: Perfil = { anioIngresoCBC: 2022, incluirCBCEnPromedio: true };

let estado: Estado = {
  listo: false,
  progreso: { perfil: PERFIL_INICIAL, materias: {} },
  escenarios: [],
  config: { urlHorarios: URL_OFICIAL, formato: 'auto', catedrasSeguidas: [] },
  horarios: { instalados: null, instaladoEn: null, pendiente: null, cambiosPendientes: [], periodoNuevo: false, plegado: false, novedades: [], ultimaConsulta: null, error: null, cargando: false },
  agenda: AGENDA_VACIA,
  cuenta: { email: null, usuario: null, modificado: null, ultimaNube: null, errorNube: null },
};
const subs = new Set<() => void>();

function set(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  subs.forEach((f) => f());
}
function setHorarios(parcial: Partial<EstadoHorarios>) {
  set({ horarios: { ...estado.horarios, ...parcial } });
  const h = estado.horarios;
  void almacen.set(CLAVES.horariosInstalados, { instalados: h.instalados, instaladoEn: h.instaladoEn, novedades: h.novedades, ultimaConsulta: h.ultimaConsulta });
  void almacen.set(CLAVES.horariosPendientes, { pendiente: h.pendiente, cambiosPendientes: h.cambiosPendientes, periodoNuevo: h.periodoNuevo, plegado: h.plegado });
}

export function useEstado(): Estado {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => estado);
}
export const getEstado = () => estado;

// ---------- Datos de ejemplo ----------
async function demoHorarios(): Promise<HorariosData> {
  return (await import('./data/horarios-ejemplo.json')).default as unknown as HorariosData;
}
async function demoHorariosV1(): Promise<HorariosData> {
  return (await import('./data/horarios-ejemplo-v1.json')).default as unknown as HorariosData;
}
/** Copia de los horarios oficiales incluida en la app: se usa si el servidor no responde y no hay nada instalado. */
async function copiaOficial(): Promise<HorariosData> {
  return (await import('./data/horarios-oficial-copia.json')).default as unknown as HorariosData;
}

// ---------- Inicio ----------
export async function iniciar() {
  const [progreso, escenarios, config, inst, pend, agenda, cuenta] = await Promise.all([
    almacen.get<Progreso>(CLAVES.progreso), almacen.get<Escenario[]>(CLAVES.escenarios), almacen.get<Config>(CLAVES.config),
    almacen.get<Partial<EstadoHorarios>>(CLAVES.horariosInstalados), almacen.get<Partial<EstadoHorarios>>(CLAVES.horariosPendientes),
    almacen.get<Agenda>(CLAVES.agenda),
    almacen.get<Partial<EstadoCuenta>>(CLAVES.cuenta),
  ]);
  set({
    listo: true,
    progreso: progreso ?? estado.progreso,
    escenarios: escenarios ?? [],
    config: { ...estado.config, ...(config ?? {}) },
    horarios: { ...estado.horarios, ...(inst ?? {}), ...(pend ?? {}) },
    agenda: { ...AGENDA_VACIA, ...(agenda ?? {}) },
    cuenta: { ...estado.cuenta, ...(cuenta ?? {}), errorNube: null },
  });
  if (URLS_HORARIOS_VIEJAS.includes(estado.config.urlHorarios)) setConfig({ urlHorarios: URL_OFICIAL });
  if (estado.config.urlHorarios === URL_DEMO && !estado.config.fuenteManual) {
    // Versiones anteriores arrancaban con datos de ejemplo: se pasa a la fuente oficial.
    cambiarFuente(URL_OFICIAL, 'auto', false);
  }
  if (!estado.horarios.instalados && estado.config.urlHorarios === URL_DEMO) {
    // Primera vez en modo ejemplo: se instala la versión 1 para poder mostrar el aviso de actualización.
    setHorarios({ instalados: await demoHorariosV1(), instaladoEn: new Date().toISOString() });
  }
  void actualizarHorarios();
}

// ---------- Progreso ----------
function guardarProgreso(p: Progreso, tocado = true) {
  set({ progreso: p });
  if (tocado) tocar();
  void almacen.set(CLAVES.progreso, p);
}

export function setRegistro(id: string, cambios: Partial<RegistroMateria>) {
  const p = estado.progreso;
  const actual = p.materias[id] ?? { estado: 'no_cursada' as const };
  const nuevo = { ...actual, ...cambios };
  const materias = { ...p.materias, [id]: nuevo };
  if (nuevo.estado === 'no_cursada' && !nuevo.interes && !nuevo.comision && !nuevo.aplazos?.length && !nuevo.variante) delete materias[id];
  guardarProgreso({ ...p, materias });
}

export function setPerfil(cambios: Partial<Perfil>) {
  guardarProgreso({ ...estado.progreso, perfil: { ...estado.progreso.perfil, ...cambios } });
}

export function reemplazarProgreso(p: Progreso) {
  guardarProgreso(p);
}

export async function cargarAlumnoEjemplo() {
  const m: Record<string, RegistroMateria> = {};
  for (const id of motor.plan.grupos['@CBC'].ids) m[id] = { estado: 'aprobada', nota: 7 + (id.length % 3), fechaAprobacion: '2021-12-10' };
  const ap = (id: string, nota: number, fecha: string, aplazos?: number[]) => (m[id] = { estado: 'aprobada', nota, fechaAprobacion: fecha, aplazos });
  ap('ppb', 8, '2022-07-20'); ap('est', 6, '2022-12-12', [2]); ap('soc', 9, '2022-07-25'); ap('apr', 7, '2023-02-20');
  ap('freud', 8, '2023-02-27'); ap('neuro', 5, '2023-07-18', [3]); ap('e-pol', 9, '2023-07-01');
  m['metod'] = { estado: 'regular', fechaRegularidad: '2025-03-01', cuatrimestre: '2024-2C' };
  m['adol'] = { estado: 'regular', fechaRegularidad: '2025-12-05', cuatrimestre: '2025-2C' };
  m['hist'] = { estado: 'cursando', cuatrimestre: '2026-2C', comision: { catedraId: 34, comision: '1' } };
  m['grupos'] = { estado: 'cursando', cuatrimestre: '2026-2C' };
  m['e-lac'] = { estado: 'no_cursada', interes: true };
  guardarProgreso({ perfil: { nombre: 'Alumno de ejemplo', anioIngresoCBC: 2021, anioInicioCarrera: 2022, incluirCBCEnPromedio: true }, materias: m });
  setConfig({ catedrasSeguidas: [34] });
  if (!estado.agenda.eventos.length) {
    const en = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return hoyLocal(d); };
    const ahora = new Date().toISOString();
    const g: Grupo = { id: 'ejemplo-hist-c1', nombre: 'Historia · Comisión 1', unido: ahora };
    const ev = (agenda: string, tipo: Evento['tipo'], materiaId: string, n: number, extra: Partial<Evento> = {}): Evento =>
      ({ id: nuevoId(), agenda, tipo, titulo: '', materiaId, fecha: en(n), actualizado: ahora, ...extra });
    guardarAgenda({ ...estado.agenda, grupos: [g], eventos: [
      ev(g.id, 'parcial', 'hist', 2, { hora: '18:00', nota: 'Unidades 1 a 3', autor: 'Lucía' }),
      ev(PROPIA, 'tp', 'grupos', 6, { titulo: 'Entrega TP observación de grupo' }),
      ev(g.id, 'tp', 'hist', 12, { autor: 'Martín' }),
      ev(PROPIA, 'final', 'metod', 24, { hora: '09:00' }),
    ] });
  }
  if (estado.config.urlHorarios === URL_DEMO) {
    // Vuelve a la versión 1 de los horarios de ejemplo para mostrar el aviso de actualización.
    setHorarios({ instalados: await demoHorariosV1(), instaladoEn: new Date().toISOString(), pendiente: null, cambiosPendientes: [], novedades: [], plegado: false });
    await actualizarHorarios();
  }
}

// ---------- Export / import ----------
export function exportarJSON(): string {
  return JSON.stringify({
    app: 'app-psico', esquema: 1, plan: motor.plan.id, exportado: new Date().toISOString(),
    progreso: estado.progreso, escenarios: estado.escenarios, config: estado.config, agenda: estado.agenda,
  }, null, 2);
}

export function importarJSON(texto: string): string {
  const d = JSON.parse(texto);
  if (d.app !== 'app-psico' || !d.progreso?.materias) throw new Error('El archivo no es un export de esta app.');
  const desconocidas = Object.keys(d.progreso.materias).filter((id) => !motor.porId.has(id));
  for (const id of desconocidas) delete d.progreso.materias[id];
  guardarProgreso({ perfil: { ...PERFIL_INICIAL, ...d.progreso.perfil }, materias: d.progreso.materias });
  if (Array.isArray(d.escenarios)) setEscenarios(d.escenarios);
  if (d.config) setConfig(d.config);
  if (d.agenda?.eventos) guardarAgenda({ ...AGENDA_VACIA, ...d.agenda });
  return desconocidas.length ? `Importado. Se ignoraron ${desconocidas.length} materias que no están en el plan.` : 'Importado.';
}

// ---------- Escenarios ----------
export function setEscenarios(e: Escenario[]) {
  set({ escenarios: e });
  tocar();
  void almacen.set(CLAVES.escenarios, e);
}

// ---------- Configuración ----------
export function setConfig(c: Partial<Config>) {
  set({ config: { ...estado.config, ...c } });
  void almacen.set(CLAVES.config, estado.config);
}

export function toggleSeguirCatedra(id: number) {
  const s = new Set(estado.config.catedrasSeguidas);
  if (s.has(id)) s.delete(id); else s.add(id);
  setConfig({ catedrasSeguidas: [...s] });
}

/** Cátedras y materias que sigue el estudiante: las marcadas, las de sus comisiones y las que cursa o le interesan. */
export function seguidos() {
  const cat = new Set(estado.config.catedrasSeguidas);
  const mat = new Set<string>();
  for (const [id, r] of Object.entries(estado.progreso.materias)) {
    if (r.comision) cat.add(r.comision.catedraId);
    if (r.estado === 'cursando' || r.interes) mat.add(id);
  }
  return { catedras: cat, materias: mat };
}

// ---------- Horarios ----------
/** Cambia el servidor de horarios. Si es otra fuente, se descarta lo instalado para no mezclar datos. */
export function cambiarFuente(url: string, formato: Formato | 'auto', manual = true) {
  const otra = url !== estado.config.urlHorarios;
  setConfig({ urlHorarios: url, formato, fuenteManual: manual && url !== URL_OFICIAL });
  if (otra) setHorarios({ instalados: null, instaladoEn: null, pendiente: null, cambiosPendientes: [], periodoNuevo: false, novedades: [], error: null });
}
export async function actualizarHorarios() {
  const { config, horarios } = estado;
  setHorarios({ cargando: true, error: null });
  try {
    const { datos } = await descargarHorarios(config.urlHorarios, config.formato, demoHorarios);
    const ahora = new Date().toISOString();
    const inst = horarios.instalados;
    if (!inst) {
      setHorarios({ instalados: datos, instaladoEn: ahora, ultimaConsulta: ahora, cargando: false, pendiente: null, cambiosPendientes: [] });
      return;
    }
    if (versionDe(datos) === versionDe(inst) && datos.periodo === inst.periodo) {
      setHorarios({ ultimaConsulta: ahora, cargando: false });
      return;
    }
    const periodoNuevo = datos.periodo !== inst.periodo;
    const todos = datos.cambios?.length ? datos.cambios : comparar(inst, datos);
    const s = seguidos();
    const afectan = todos.filter((c) => s.catedras.has(c.catedra_id) || s.materias.has(vincular(c.materia) ?? ''));
    if (!periodoNuevo && !afectan.length) {
      // Nada de lo que sigue cambió: se instala en silencio.
      setHorarios({ instalados: datos, instaladoEn: ahora, ultimaConsulta: ahora, cargando: false, pendiente: null, cambiosPendientes: [], novedades: [] });
      return;
    }
    const mismaPendiente = h0(horarios.pendiente) === versionDe(datos);
    setHorarios({ pendiente: datos, cambiosPendientes: afectan, periodoNuevo, ultimaConsulta: ahora, cargando: false, plegado: mismaPendiente ? horarios.plegado : false });
  } catch (e) {
    if (!estado.horarios.instalados && config.urlHorarios === URL_OFICIAL) {
      const copia = await copiaOficial();
      const fecha = copia.obtenido ? new Date(copia.obtenido).toLocaleDateString('es-AR') : '';
      setHorarios({ instalados: copia, instaladoEn: new Date().toISOString(), cargando: false,
        error: `Sin conexión con el servidor de horarios: se muestra la copia incluida en la app${fecha ? ` (${fecha})` : ''}.` });
      return;
    }
    setHorarios({ cargando: false, error: (e as Error).message });
  }
}

export function instalarHorarios() {
  const h = estado.horarios;
  if (!h.pendiente) return;
  setHorarios({ instalados: h.pendiente, instaladoEn: new Date().toISOString(), novedades: h.cambiosPendientes, pendiente: null, cambiosPendientes: [], periodoNuevo: false, plegado: false });
}

export function ahoraNo() {
  setHorarios({ plegado: true });
}

export function desplegarAviso() {
  setHorarios({ plegado: false });
}

const h0 = (d: HorariosData | null) => (d ? versionDe(d) : null);

export function descartarNovedades() {
  setHorarios({ novedades: [] });
}

// ---------- Agenda ----------
function guardarAgenda(a: Agenda) {
  set({ agenda: a });
  void almacen.set(CLAVES.agenda, a);
}

export function setAgenda(c: Partial<Agenda>) {
  guardarAgenda({ ...estado.agenda, ...c });
}

export type DatosEvento = Omit<Evento, 'id' | 'actualizado' | 'autor' | 'borrado'>;

export function guardarEvento(datos: DatosEvento, id?: string) {
  tocar();
  const a = estado.agenda;
  const ahora = new Date().toISOString();
  const previo = id ? a.eventos.find((e) => e.id === id) : undefined;
  const mudado = !!previo && previo.agenda !== datos.agenda;
  const ev: Evento = { ...previo, ...datos, id: !previo || mudado ? nuevoId() : previo.id, actualizado: ahora, autor: previo?.autor ?? (estado.progreso.perfil.nombre || estado.cuenta.email?.split('@')[0]) };
  delete ev.borrado;
  if (!ev.hora) delete ev.hora;
  if (!ev.nota) delete ev.nota;
  if (!ev.materiaId) delete ev.materiaId;
  let eventos = previo && !mudado ? a.eventos.map((e) => (e.id === previo.id ? ev : e)) : [...a.eventos, ev];
  let pendientes = conPendiente(a, ev);
  if (previo && mudado) {
    // Cambió de agenda: sale de la anterior (en un grupo queda como borrado para que les llegue a los demás).
    const baja = { ...previo, borrado: true, actualizado: ahora };
    eventos = previo.agenda === PROPIA ? eventos.filter((e) => e.id !== previo.id) : eventos.map((e) => (e.id === previo.id ? baja : e));
    if (previo.agenda !== PROPIA) pendientes = conPendiente({ ...a, pendientes }, baja);
  }
  guardarAgenda({ ...a, eventos, pendientes });
  programarSync();
}

function conPendiente(a: Agenda, ev: Evento): string[] | undefined {
  if (ev.agenda === PROPIA) return a.pendientes;
  return [...new Set([...(a.pendientes ?? []), ev.id])];
}

export function borrarEvento(id: string) {
  tocar();
  const a = estado.agenda;
  const ev = a.eventos.find((e) => e.id === id);
  if (!ev) return;
  // En la agenda propia se borra; en un grupo queda marcado para que el borrado llegue a los demás.
  const eventos = ev.agenda === PROPIA ? a.eventos.filter((e) => e.id !== id)
    : a.eventos.map((e) => (e.id === id ? { ...e, borrado: true, actualizado: new Date().toISOString() } : e));
  guardarAgenda({ ...a, eventos, pendientes: conPendiente(a, ev) });
  programarSync();
}

export function crearGrupo(nombre: string): Grupo {
  tocar();
  const g: Grupo = { id: nuevoId(), nombre: nombre.trim() || 'Mi grupo', unido: new Date().toISOString() };
  guardarAgenda({ ...estado.agenda, grupos: [...estado.agenda.grupos, g] });
  return g;
}

export function renombrarGrupo(id: string, nombre: string) {
  tocar();
  guardarAgenda({ ...estado.agenda, grupos: estado.agenda.grupos.map((g) => (g.id === id ? { ...g, nombre } : g)) });
}

export function salirDeGrupo(id: string) {
  tocar();
  const a = estado.agenda;
  guardarAgenda({ ...a, grupos: a.grupos.filter((g) => g.id !== id), eventos: a.eventos.filter((e) => e.agenda !== id) });
}

export function codigoDeGrupo(id: string): string {
  const g = estado.agenda.grupos.find((x) => x.id === id);
  if (!g) throw new Error('No existe ese grupo.');
  return codificar(g, estado.agenda.eventos, !srvAgenda);
}

/** Suma un grupo (o lo actualiza si ya estaba) a partir de un código o link. Devuelve un resumen. */
export function unirseConCodigo(texto: string): { grupo: Grupo; mensaje: string } {
  tocar();
  const p = decodificar(texto);
  const a = estado.agenda;
  let grupo = a.grupos.find((g) => g.id === p.grupo.id);
  const yaEstaba = !!grupo;
  if (!grupo) grupo = { ...p.grupo, unido: new Date().toISOString() };
  const r = fusionar(a.eventos, p.eventos);
  guardarAgenda({ ...a, grupos: yaEstaba ? a.grupos : [...a.grupos, grupo], eventos: r.eventos });
  void sincronizarAgenda();
  const partes = [r.nuevos && (r.nuevos === 1 ? '1 evento nuevo' : `${r.nuevos} eventos nuevos`), r.cambiados && (r.cambiados === 1 ? '1 actualizado' : `${r.cambiados} actualizados`)].filter(Boolean);
  return { grupo, mensaje: `${yaEstaba ? 'Actualizaste' : 'Te sumaste a'} “${grupo.nombre}”${partes.length ? ': ' + partes.join(' y ') : ': ya tenías todo al día'}.` };
}

// ---------- Sincronización de agendas compartidas ----------
let srvAgenda = SERVIDOR_AGENDA;
/** Para pruebas o para apuntar a otro servidor. */
export function setServidorAgenda(s: typeof SERVIDOR_AGENDA) { srvAgenda = s; }
export const hayServidorAgenda = () => !!srvAgenda;
let syncEnCurso: Promise<void> | null = null;
let otraVuelta = false;
let timerSync: ReturnType<typeof setTimeout> | undefined;

function programarSync() {
  if (!srvAgenda) return;
  clearTimeout(timerSync);
  timerSync = setTimeout(() => void sincronizarAgenda(), 800);
}

/** Sube lo pendiente y trae lo nuevo de cada grupo. Si no hay conexión, queda pendiente para la próxima. */
export function sincronizarAgenda(): Promise<void> {
  if (!srvAgenda) return Promise.resolve();
  if (syncEnCurso) { otraVuelta = true; return syncEnCurso; }
  syncEnCurso = (async () => {
    try {
      do { otraVuelta = false; await unaVuelta(srvAgenda!); } while (otraVuelta);
    } finally {
      syncEnCurso = null;
    }
  })();
  return syncEnCurso;
}

async function unaVuelta(srv: NonNullable<typeof SERVIDOR_AGENDA>): Promise<void> {
  try {
    for (const g of estado.agenda.grupos.filter((x) => sincronizable(x.id))) {
      const a = estado.agenda;
      const primeraVez = !a.sync?.[g.id];
      const pend = new Set(a.pendientes ?? []);
      // La primera vez se sube todo lo que había del grupo (por ejemplo, de antes de tener servidor).
      const aSubir = a.eventos.filter((e) => e.agenda === g.id && (primeraVez || pend.has(e.id)));
      if (aSubir.length) await subir(srv, g.id, aSubir);
      const subidos = new Map(aSubir.map((e) => [e.id, e.actualizado]));
      const { eventos, ultimo } = await traer(srv, g.id, a.sync?.[g.id]);
      const b = estado.agenda;
      // Lo que se editó mientras se subía sigue pendiente (su "actualizado" cambió).
      const sigue = (b.pendientes ?? []).filter((id) => !subidos.has(id) || b.eventos.find((e) => e.id === id)?.actualizado !== subidos.get(id));
      guardarAgenda({ ...b, eventos: fusionar(b.eventos, eventos).eventos, pendientes: sigue, sync: { ...b.sync, [g.id]: ultimo ?? b.sync?.[g.id] ?? new Date(0).toISOString() } });
    }
    setAgenda({ ultimaSync: new Date().toISOString(), errorSync: null });
  } catch (e) {
    setAgenda({ errorSync: (e as Error).message });
  }
}

// ---------- Cuenta y respaldo en la nube ----------
function setCuenta(c: Partial<EstadoCuenta>) {
  set({ cuenta: { ...estado.cuenta, ...c } });
  const { email, usuario, modificado, ultimaNube } = estado.cuenta;
  void almacen.set(CLAVES.cuenta, { email, usuario, modificado, ultimaNube });
}

let timerNube: ReturnType<typeof setTimeout> | undefined;
function tocar() {
  setCuenta({ modificado: new Date().toISOString() });
  if (!estado.cuenta.usuario) return;
  clearTimeout(timerNube);
  timerNube = setTimeout(() => void sincronizarNube(), 3000);
}

/** Lo que viaja a la nube: todo lo del alumno salvo los horarios (que se bajan solos). */
function paqueteNube() {
  return { esquema: 1, progreso: estado.progreso, escenarios: estado.escenarios, agenda: { grupos: estado.agenda.grupos, eventos: estado.agenda.eventos }, catedrasSeguidas: estado.config.catedrasSeguidas };
}

function aplicarNube(d: any, actualizado: string) {
  if (d?.progreso?.materias) {
    for (const id of Object.keys(d.progreso.materias)) if (!motor.porId.has(id)) delete d.progreso.materias[id];
    guardarProgreso({ perfil: { ...PERFIL_INICIAL, ...d.progreso.perfil }, materias: d.progreso.materias }, false);
  }
  if (Array.isArray(d?.escenarios)) { set({ escenarios: d.escenarios }); void almacen.set(CLAVES.escenarios, d.escenarios); }
  if (Array.isArray(d?.catedrasSeguidas)) setConfig({ catedrasSeguidas: d.catedrasSeguidas });
  if (d?.agenda) {
    const a = estado.agenda;
    const grupos = [...a.grupos, ...(d.agenda.grupos ?? []).filter((g: Grupo) => !a.grupos.some((x) => x.id === g.id))];
    guardarAgenda({ ...a, grupos, eventos: fusionar(a.eventos, d.agenda.eventos ?? []).eventos });
  }
  setCuenta({ modificado: actualizado });
}

let nubeEnCurso: Promise<void> | null = null;
/** Gana lo más nuevo: si la nube tiene cambios posteriores, se bajan; si no, se sube lo de este dispositivo. */
export function sincronizarNube(): Promise<void> {
  if (!estado.cuenta.usuario) return Promise.resolve();
  if (nubeEnCurso) return nubeEnCurso;
  nubeEnCurso = (async () => {
    try {
      const nube = await import('./nube/cuenta');
      const u = await nube.usuarioActual();
      if (!u) { setCuenta({ usuario: null, email: null, errorNube: 'La sesión venció. Volvé a ingresar.' }); return; }
      const r = await nube.bajarRespaldo();
      const local = estado.cuenta.modificado;
      if (r && (!local || r.actualizado > local)) aplicarNube(r.datos, r.actualizado);
      else if (!r || (local && local > r.actualizado)) await nube.subirRespaldo(u.id, paqueteNube(), local ?? new Date().toISOString());
      setCuenta({ ultimaNube: new Date().toISOString(), errorNube: null });
      void sincronizarAgenda();
    } catch (e) {
      setCuenta({ errorNube: (e as Error).message });
    } finally {
      nubeEnCurso = null;
    }
  })();
  return nubeEnCurso;
}

export async function pedirCodigo(email: string) {
  const nube = await import('./nube/cuenta');
  const { Capacitor } = await import('@capacitor/core');
  await nube.enviarCodigo(email, Capacitor.isNativePlatform());
}

export async function entrarConGoogle() {
  const nube = await import('./nube/cuenta');
  const { Capacitor } = await import('@capacitor/core');
  await nube.ingresarConGoogle(Capacitor.isNativePlatform());
}

/** Completa el ingreso cuando se abre el link del correo (en la web o en la app). Devuelve un mensaje para mostrar. */
export async function ingresarConLinkDelCorreo(url: string): Promise<string | null> {
  const nube = await import('./nube/cuenta');
  const d = nube.datosDelLink(url);
  if (!d) return null;
  if ('error' in d) { setCuenta({ errorNube: d.error }); return d.error; }
  try {
    const email = await nube.ingresarConLink(d);
    const u = await nube.usuarioActual();
    setCuenta({ usuario: u?.id ?? null, email: u?.email ?? email, errorNube: null });
    await sincronizarNube();
    return `Ingresaste como ${u?.email ?? email}.`;
  } catch (e) {
    setCuenta({ errorNube: (e as Error).message });
    return (e as Error).message;
  }
}

export async function ingresarConCodigo(email: string, codigo: string) {
  const nube = await import('./nube/cuenta');
  await nube.verificarCodigo(email, codigo);
  const u = await nube.usuarioActual();
  setCuenta({ usuario: u?.id ?? null, email: u?.email ?? email, errorNube: null });
  await sincronizarNube();
}

export async function salirDeCuenta() {
  const nube = await import('./nube/cuenta');
  await nube.cerrarSesion().catch(() => {});
  setCuenta({ usuario: null, email: null, ultimaNube: null, errorNube: null });
}
