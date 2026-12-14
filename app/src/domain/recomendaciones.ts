// Motor de recomendaciones: mira el estado actual y propone qué conviene hacer ahora.
import type { Motor } from './motor';
import type { Progreso } from './types';

export type Prioridad = 'alta' | 'media' | 'baja';
export interface Recomendacion {
  id: string;
  prioridad: Prioridad;
  tipo: 'vencimiento' | 'final' | 'cursar' | 'bloqueo' | 'limite' | 'electiva' | 'requisito' | 'permanencia';
  titulo: string;
  detalle: string;
  materias: string[];
}

const PESO: Record<Prioridad, number> = { alta: 0, media: 1, baja: 2 };
const fmt = (d: Date) => d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

export function recomendar(motor: Motor, p: Progreso, hoy = new Date()): Recomendacion[] {
  const out: Recomendacion[] = [];
  const disp = (id: string) => motor.disponibilidad(p, id, { hoy });
  const pendientes = (ids: Iterable<string>) => [...ids].filter((x) => {
    const d = disp(x);
    return d !== 'aprobada' && d !== 'no_aplica';
  });
  const materias = motor.plan.materias.filter((m) => motor.aplica(p, m));

  // 1. Regularidades por vencer o vencidas.
  for (const m of materias) {
    const e = motor.estadoEfectivo(p, m.id, hoy);
    if (e === 'vencida') {
      out.push({ id: `venc-${m.id}`, prioridad: 'alta', tipo: 'vencimiento', materias: [m.id],
        titulo: `Venció la cursada de ${m.nombre}`,
        detalle: `Pasaron más de ${motor.reglas.regularidad.vigenciaMeses / 12} años desde que la regularizaste. Hay que recursarla, o pedir prórroga si todavía estás a tiempo (trámite "Prórroga a finales").` });
    } else if (e === 'regular') {
      const v = motor.venceRegularidad(p, m.id);
      if (v) {
        const dias = Math.round((v.getTime() - hoy.getTime()) / 864e5);
        if (dias <= 120) out.push({ id: `porvencer-${m.id}`, prioridad: 'alta', tipo: 'vencimiento', materias: [m.id],
          titulo: `Rendí ${m.nombre} antes del ${fmt(v)}`,
          detalle: `Te quedan ${dias} días de regularidad.` });
      }
    }
  }

  // 2. Finales habilitados, ordenados por cuánto destraban.
  const finales = materias.filter((m) => disp(m.id) === 'habilitada_final')
    .map((m) => ({ m, destraba: pendientes(motor.desbloqueaTotal(m.id)).filter((x) => motor.materia(x).tipo !== 'electiva') }))
    .sort((a, b) => b.destraba.length - a.destraba.length);
  finales.forEach(({ m, destraba }, i) => {
    const nombres = destraba.slice(0, 3).map((x) => motor.materia(x).abrev).join(', ');
    out.push({ id: `final-${m.id}`, prioridad: destraba.length >= 3 || i === 0 ? 'alta' : 'media', tipo: 'final', materias: [m.id, ...destraba],
      titulo: `Rendí el final de ${m.nombre}`,
      detalle: destraba.length
        ? `Encadena ${destraba.length} materia${destraba.length > 1 ? 's' : ''} obligatoria${destraba.length > 1 ? 's' : ''} que te faltan (${nombres}${destraba.length > 3 ? '…' : ''}). Aprobarla destraba sus finales y, en el Ciclo Profesional, su cursada.`
        : 'Está habilitada y no traba a otras, pero suma al avance y al promedio.' });
  });

  // 3. Finales bloqueados por otro final.
  for (const m of materias.filter((x) => disp(x.id) === 'final_bloqueado')) {
    const faltan = motor.chequear(p, m, 'final', { hoy }).filter((c) => !c.cumple).map((c) => c.nombre);
    out.push({ id: `bloq-final-${m.id}`, prioridad: 'media', tipo: 'bloqueo', materias: [m.id],
      titulo: `Para rendir ${m.nombre} primero aprobá ${faltan.join(' y ')}`,
      detalle: 'La ordenanza pide los finales de las correlativas aprobados para rendir el final.' });
  }

  // 4. Tope de inscripción: los finales adeudados cuentan.
  const lim = motor.limiteInscripcion(p, hoy);
  if (lim.adeudados > 0 && lim.adeudados + lim.cursando >= lim.max - 1) {
    out.push({ id: 'limite', prioridad: lim.libres === 0 ? 'alta' : 'media', tipo: 'limite', materias: [],
      titulo: lim.libres === 0 ? 'Llegaste al tope de inscripción' : `Te queda lugar para ${lim.libres} materia${lim.libres > 1 ? 's' : ''}`,
      detalle: `El máximo es ${lim.max} por cuatrimestre e incluye los finales que adeudás (tenés ${lim.adeudados}). Rendir finales antes de la inscripción libera lugar.` });
  }

  // 5. Qué cursar el próximo cuatrimestre: obligatorias disponibles con la cadena más larga detrás.
  const cursables = materias.filter((m) => m.tipo !== 'electiva' && m.tipo !== 'tesis' && disp(m.id) === 'disponible')
    .sort((a, b) => motor.caminoCritico(b.id) - motor.caminoCritico(a.id) || motor.desbloqueaTotal(b.id).size - motor.desbloqueaTotal(a.id).size);
  const cupo = Math.max(1, lim.libres);
  cursables.slice(0, Math.max(cupo, 2)).forEach((m, i) => {
    const cadena = motor.caminoCritico(m.id);
    out.push({ id: `cursar-${m.id}`, prioridad: i < cupo ? 'media' : 'baja', tipo: 'cursar', materias: [m.id],
      titulo: `Cursá ${m.nombre}${m.anual ? ' (anual)' : ''}`,
      detalle: cadena > 2
        ? `Abre una cadena de ${cadena} cuatrimestres hasta el final de la carrera: atrasarla atrasa el egreso.`
        : `Ya cumplís las correlativas para cursarla.` });
  });

  // 6. Materias a un paso de desbloquearse.
  for (const m of materias.filter((x) => x.tipo !== 'electiva' && disp(x.id) === 'bloqueada')) {
    const faltan = motor.chequear(p, m, 'cursar', { hoy }).filter((c) => !c.cumple);
    if (faltan.length === 1) out.push({ id: `cerca-${m.id}`, prioridad: 'baja', tipo: 'bloqueo', materias: [m.id],
      titulo: `Te falta solo ${faltan[0].nombre} para cursar ${m.nombre}`,
      detalle: faltan[0].cond === 'final' ? 'Necesitás el final aprobado.' : 'Alcanza con regularizarla.' });
  }

  // 7. Electivas.
  const r = motor.resumenAvance(p, hoy);
  const c = r.electivas.cupo;
  for (const ciclo of ['CFG', 'CFP'] as const) {
    const faltan = c.sinDistincion ? c.total - r.electivas.contables : c[ciclo] - r.electivas[ciclo];
    if (faltan <= 0 || (c.sinDistincion && ciclo === 'CFP')) continue;
    const disponibles = materias.filter((m) => m.tipo === 'electiva' && (c.sinDistincion || m.ciclo === ciclo) && disp(m.id) === 'disponible');
    if (disponibles.length) out.push({ id: `elect-${ciclo}`, prioridad: 'baja', tipo: 'electiva', materias: disponibles.map((m) => m.id),
      titulo: `Te faltan ${faltan} electiva${faltan > 1 ? 's' : ''}${c.sinDistincion ? '' : ciclo === 'CFG' ? ' del Ciclo General' : ' del Ciclo Profesional'}`,
      detalle: `Ya podés cursar ${disponibles.length}: por ejemplo ${disponibles.slice(0, 3).map((m) => m.nombre).join(', ')}.` });
  }

  // 8. Idioma.
  for (const id of ['idioma1', 'idioma2']) {
    const m = motor.porId.get(id);
    if (m && motor.aplica(p, m) && disp(id) === 'disponible') {
      out.push({ id: `req-${id}`, prioridad: 'media', tipo: 'requisito', materias: [id],
        titulo: `Ya podés hacer ${m.abrev}`, detalle: 'No traba el Ciclo Profesional, pero es requisito para recibirte. Conviene sacarlo de encima temprano.' });
    }
  }

  // 9. Permanencia: aplazos.
  const prom = motor.promedio(p);
  const maxAp = motor.reglas.permanencia.maxAplazos;
  if (prom.aplazos >= Math.ceil(maxAp * 0.6)) out.push({ id: 'aplazos', prioridad: prom.aplazos >= maxAp - 2 ? 'alta' : 'media', tipo: 'permanencia', materias: [],
    titulo: `Llevás ${prom.aplazos} aplazos de un máximo de ${maxAp}`,
    detalle: 'Superar el 33% de aplazos hace perder la regularidad en la carrera (Res. CS 1648/91). Rendí cuando estés bien preparado.' });

  return out.sort((a, b) => PESO[a.prioridad] - PESO[b.prioridad]);
}
