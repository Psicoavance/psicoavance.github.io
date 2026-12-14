// Motor de correlatividades: todo lo que se deriva del plan + reglas + progreso.
import type {
  ChequeoRequisito, Condicion, Disponibilidad, EstadoMateria, Materia, Plan, Progreso,
  RegistroMateria, Reglas, Requisito,
} from './types';

export interface Opciones {
  hoy?: Date;
  /** Materias que se cursarían en el mismo cuatrimestre (simulador): habilitan la excepción de simultaneidad. */
  enSimultaneo?: Set<string>;
}

const VACIO: RegistroMateria = { estado: 'no_cursada' };

export function sumarMeses(iso: string, meses: number): Date {
  const d = new Date(iso + 'T00:00:00');
  d.setMonth(d.getMonth() + meses);
  return d;
}

export class Motor {
  readonly plan: Plan;
  readonly reglas: Reglas;
  readonly porId: Map<string, Materia>;
  /** id → materias que la tienen como correlativa (para cursar, en cualquier variante). */
  readonly dependientes: Map<string, Set<string>>;
  private memoCamino = new Map<string, number>();

  constructor(plan: Plan, reglas: Reglas) {
    this.plan = plan;
    this.reglas = reglas;
    this.porId = new Map(plan.materias.map((m) => [m.id, m]));
    this.dependientes = new Map(plan.materias.map((m) => [m.id, new Set<string>()]));
    for (const m of plan.materias) {
      for (const r of this.todasLasCorrelativas(m)) {
        for (const id of this.expandir(r.id)) this.dependientes.get(id)?.add(m.id);
      }
    }
  }

  materia(id: string): Materia {
    const m = this.porId.get(id);
    if (!m) throw new Error(`Materia desconocida: ${id}`);
    return m;
  }

  nombreReq(id: string): string {
    return this.plan.grupos[id]?.nombre ?? this.porId.get(id)?.nombre ?? id;
  }

  expandir(id: string): string[] {
    return this.plan.grupos[id]?.ids ?? [id];
  }

  todasLasCorrelativas(m: Materia): Requisito[] {
    const vs = m.variantes?.flatMap((v) => v.correlativas) ?? [];
    return [...m.correlativas, ...vs];
  }

  registro(p: Progreso, id: string): RegistroMateria {
    return p.materias[id] ?? VACIO;
  }

  /** Estado efectivo: la regularidad vencida deja de contar. */
  estadoEfectivo(p: Progreso, id: string, hoy = new Date()): EstadoMateria | 'vencida' {
    const r = this.registro(p, id);
    if (r.estado === 'regular' && r.fechaRegularidad) {
      const vence = sumarMeses(r.fechaRegularidad, this.reglas.regularidad.vigenciaMeses);
      if (vence < hoy) return 'vencida';
    }
    return r.estado;
  }

  venceRegularidad(p: Progreso, id: string): Date | null {
    const r = this.registro(p, id);
    if (r.estado !== 'regular' || !r.fechaRegularidad) return null;
    return sumarMeses(r.fechaRegularidad, this.reglas.regularidad.vigenciaMeses);
  }

  aplica(p: Progreso, m: Materia): boolean {
    if (m.tipo === 'tesis') return p.perfil.anioIngresoCBC >= this.reglas.tesis.aplicaDesdeIngreso;
    if (m.tipo === 'requisito') return p.perfil.anioIngresoCBC >= this.reglas.idioma.aplicaDesdeIngreso;
    return true;
  }

  cumpleId(p: Progreso, id: string, cond: Condicion, hoy: Date): boolean {
    return this.expandir(id).every((x) => {
      const e = this.estadoEfectivo(p, x, hoy);
      return cond === 'final' ? e === 'aprobada' : e === 'aprobada' || e === 'regular';
    });
  }

  /** Requisitos para cursar, incluidos los de ingreso al ciclo y los del área elegida. */
  requisitosCursar(p: Progreso, m: Materia): Requisito[] {
    const base = this.reglas.correlatividad.paraCursar;
    let reqs = m.correlativas;
    if (m.variantes?.length) {
      const v = m.variantes.find((x) => x.id === this.registro(p, m.id).variante);
      reqs = v ? v.correlativas : [];
    }
    const ingreso = m.ciclo !== 'CBC' ? this.plan.ciclos[m.ciclo]?.requisitosIngreso ?? [] : [];
    const out = reqs.map((r) => ({ ...r, cond: r.cond ?? base }));
    for (const r of ingreso) if (!out.some((x) => x.id === r.id)) out.push({ ...r, cond: r.cond ?? base });
    return out;
  }

  requisitosFinal(p: Progreso, m: Materia): Requisito[] {
    const base = this.reglas.correlatividad.paraRendirFinal;
    if (m.correlativasFinal) return m.correlativasFinal.map((r) => ({ ...r, cond: r.cond ?? base }));
    // Mismas correlativas que para cursar (incluido el ingreso al ciclo), exigidas con final aprobado.
    return this.requisitosCursar(p, m).map((r) => ({ id: r.id, cond: base }));
  }

  chequear(p: Progreso, m: Materia, para: 'cursar' | 'final', o: Opciones = {}): ChequeoRequisito[] {
    const hoy = o.hoy ?? new Date();
    const reqs = para === 'cursar' ? this.requisitosCursar(p, m) : this.requisitosFinal(p, m);
    return reqs.map((req) => {
      const cond = req.cond as Condicion;
      let cumple = this.cumpleId(p, req.id, cond, hoy);
      let porSimultaneidad = false;
      if (!cumple && para === 'cursar' && m.simultaneas?.includes(req.id)) {
        const e = this.estadoEfectivo(p, req.id, hoy);
        if (e === 'cursando' || o.enSimultaneo?.has(req.id)) {
          // Psicopatología cursándose en simultáneo: vale si a su vez está habilitada para cursar.
          cumple = true;
          porSimultaneidad = true;
        }
      }
      return { req, cond, nombre: this.nombreReq(req.id), cumple, porSimultaneidad };
    });
  }

  puedeCursar(p: Progreso, m: Materia, o: Opciones = {}): boolean {
    if (m.variantes?.length && !this.registro(p, m.id).variante) {
      // Sin área elegida: alcanza con que alguna área esté habilitada.
      return m.variantes.some((v) => this.puedeCursar({ ...p, materias: { ...p.materias, [m.id]: { ...this.registro(p, m.id), variante: v.id } } }, m, o));
    }
    if (m.requiereTodo) return this.faltanParaEgreso(p, o.hoy, true).length === 0;
    return this.chequear(p, m, 'cursar', o).every((c) => c.cumple);
  }

  puedeRendirFinal(p: Progreso, m: Materia, o: Opciones = {}): boolean {
    return this.chequear(p, m, 'final', o).every((c) => c.cumple);
  }

  disponibilidad(p: Progreso, id: string, o: Opciones = {}): Disponibilidad {
    const hoy = o.hoy ?? new Date();
    const m = this.materia(id);
    if (!this.aplica(p, m)) return 'no_aplica';
    const e = this.estadoEfectivo(p, id, hoy);
    if (e === 'aprobada') return 'aprobada';
    if (e === 'vencida') return 'vencida';
    if (e === 'cursando') return 'cursando';
    if (e === 'regular') return this.puedeRendirFinal(p, m, o) ? 'habilitada_final' : 'final_bloqueado';
    return this.puedeCursar(p, m, o) ? 'disponible' : 'bloqueada';
  }

  /** Materias que dependen directamente de id. */
  desbloquea(id: string): Materia[] {
    return [...(this.dependientes.get(id) ?? [])].map((x) => this.materia(x));
  }

  /** Cierre transitivo de dependientes. */
  desbloqueaTotal(id: string): Set<string> {
    const vistos = new Set<string>();
    const pila = [id];
    while (pila.length) {
      const x = pila.pop()!;
      for (const d of this.dependientes.get(x) ?? []) if (!vistos.has(d)) { vistos.add(d); pila.push(d); }
    }
    return vistos;
  }

  /** Cierre transitivo de correlativas (para resaltar en el mapa). */
  requiereTotal(id: string): Set<string> {
    const vistos = new Set<string>();
    const pila = [id];
    while (pila.length) {
      const m = this.porId.get(pila.pop()!);
      if (!m) continue;
      for (const r of m.correlativas) for (const x of this.expandir(r.id)) if (!vistos.has(x)) { vistos.add(x); pila.push(x); }
    }
    return vistos;
  }

  /** Largo (en cuatrimestres) de la cadena de obligatorias más larga que arranca en id. Mide cuellos de botella. */
  caminoCritico(id: string): number {
    const memo = this.memoCamino.get(id);
    if (memo !== undefined) return memo;
    const m = this.materia(id);
    const dur = m.anual ? 2 : 1;
    let max = 0;
    for (const d of this.dependientes.get(id) ?? []) {
      const dm = this.materia(d);
      if (dm.tipo === 'electiva') continue;
      max = Math.max(max, this.caminoCritico(d));
    }
    const v = dur + max;
    this.memoCamino.set(id, v);
    return v;
  }

  // ---------- Avance ----------

  cupoElectivas(p: Progreso): { CFG: number; CFP: number; total: number; sinDistincion: boolean } {
    if (p.perfil.anioIngresoCBC < 2001) return { CFG: 0, CFP: 0, total: this.reglas.electivas.antes2001.total, sinDistincion: true };
    const e = this.reglas.electivas.desde2001;
    return { CFG: e.CFG, CFP: e.CFP, total: e.CFG + e.CFP, sinDistincion: false };
  }

  /** Materias que cuentan para el título (sin CBC, sin requisitos ni tesis). */
  obligatoriasCarrera(): Materia[] {
    return this.plan.materias.filter((m) => m.ciclo !== 'CBC' && (m.tipo === 'obligatoria' || m.tipo === 'practica'));
  }

  resumenAvance(p: Progreso, hoy = new Date()) {
    const est = (id: string) => this.estadoEfectivo(p, id, hoy);
    const oblig = this.obligatoriasCarrera();
    const obligAprob = oblig.filter((m) => est(m.id) === 'aprobada').length;
    const cupo = this.cupoElectivas(p);
    const elect = this.plan.materias.filter((m) => m.tipo === 'electiva' && est(m.id) === 'aprobada');
    const eCFG = elect.filter((m) => m.ciclo === 'CFG').length;
    const eCFP = elect.filter((m) => m.ciclo === 'CFP').length;
    const electContables = cupo.sinDistincion ? Math.min(elect.length, cupo.total) : Math.min(eCFG, cupo.CFG) + Math.min(eCFP, cupo.CFP);
    const total = oblig.length + cupo.total;
    const aprobadas = obligAprob + electContables;
    const todas = this.plan.materias.filter((m) => m.tipo !== 'tesis' && m.tipo !== 'requisito');
    const cursando = todas.filter((m) => est(m.id) === 'cursando');
    const regulares = todas.filter((m) => est(m.id) === 'regular');
    const vencidas = todas.filter((m) => est(m.id) === 'vencida');
    const cbc = this.plan.grupos['@CBC'].ids;
    const cbcAprob = cbc.filter((id) => est(id) === 'aprobada').length;
    return {
      total, aprobadas, porcentaje: total ? aprobadas / total : 0,
      obligatorias: { total: oblig.length, aprobadas: obligAprob },
      electivas: { cupo, CFG: eCFG, CFP: eCFP, contables: electContables },
      cbc: { total: cbc.length, aprobadas: cbcAprob },
      cursando, regulares, vencidas,
      aprobadasTotales: todas.filter((m) => est(m.id) === 'aprobada').length,
    };
  }

  /** Lo que falta para recibirse (sin la tesis). */
  faltanParaEgreso(p: Progreso, hoy = new Date(), sinTesis = false): string[] {
    const faltan: string[] = [];
    const est = (id: string) => this.estadoEfectivo(p, id, hoy);
    for (const m of this.obligatoriasCarrera()) if (est(m.id) !== 'aprobada') faltan.push(m.nombre);
    const r = this.resumenAvance(p, hoy);
    const c = r.electivas.cupo;
    if (c.sinDistincion) { if (r.electivas.contables < c.total) faltan.push(`${c.total - r.electivas.contables} electiva(s)`); }
    else {
      if (r.electivas.CFG < c.CFG) faltan.push(`${c.CFG - r.electivas.CFG} electiva(s) del Ciclo General`);
      if (r.electivas.CFP < c.CFP) faltan.push(`${c.CFP - r.electivas.CFP} electiva(s) del Ciclo Profesional`);
    }
    for (const m of this.plan.materias) {
      if (m.tipo === 'requisito' && this.aplica(p, m) && est(m.id) !== 'aprobada') faltan.push(m.nombre);
      if (!sinTesis && m.tipo === 'tesis' && this.aplica(p, m) && est(m.id) !== 'aprobada') faltan.push(m.nombre);
    }
    return faltan;
  }

  /**
   * Promedio. Criterio: notas de finales (o promociones) de materias aprobadas. "Con aplazos" suma además cada
   * final desaprobado (nota < 4) como una nota más; "sin aplazos" solo cuenta las aprobadas (Res. CD 171/85).
   */
  promedio(p: Progreso) {
    const notas: number[] = [];
    const aplazos: number[] = [];
    for (const m of this.plan.materias) {
      if (m.ciclo === 'CBC' && !p.perfil.incluirCBCEnPromedio) continue;
      if (m.tipo === 'requisito' || m.tipo === 'tesis') continue;
      const r = p.materias[m.id];
      if (!r) continue;
      if (r.estado === 'aprobada' && typeof r.nota === 'number') notas.push(r.nota);
      for (const a of r.aplazos ?? []) aplazos.push(a);
    }
    const prom = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    return { sinAplazos: prom(notas), conAplazos: prom([...notas, ...aplazos]), notas: notas.length, aplazos: aplazos.length };
  }

  /** Límite de inscripción del cuatrimestre según aprobadas, contando finales adeudados. */
  limiteInscripcion(p: Progreso, hoy = new Date(), segundoCuatri = false) {
    const ins = this.reglas.inscripcion;
    const r = this.resumenAvance(p, hoy);
    const max = r.aprobadasTotales - r.cbc.aprobadas >= ins.umbralAvanzado ? ins.maxMateriasAvanzado : ins.maxMaterias;
    const adeudados = ins.cuentanFinalesAdeudados ? r.regulares.length : 0;
    const cursandoQueCuentan = r.cursando.filter((m) => !(ins.anualNoCuentaEn2C && segundoCuatri && m.anual)).length;
    return { max, adeudados, cursando: cursandoQueCuentan, libres: Math.max(0, max - adeudados - cursandoQueCuentan) };
  }
}
