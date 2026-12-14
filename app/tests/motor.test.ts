import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import plan from '../src/data/plan-1985.json';
import reglas from '../src/data/reglas.json';
import { Motor } from '../src/domain/motor';
import type { Plan, Progreso, Reglas } from '../src/domain/types';
import { calcularRuta } from '../src/domain/ruta';
import { recomendar } from '../src/domain/recomendaciones';
import { aplicarEscenario, nuevoEscenario } from '../src/domain/simulador';
import { comparar } from '../src/horarios/cambios';
import { clasesDeComision, crearVinculador, detectarChoques } from '../src/horarios/comisiones';
import { parseCSV, desdeFilas } from '../src/horarios/adaptadores';

const motor = new Motor(plan as unknown as Plan, reglas as unknown as Reglas);
const hoy = new Date('2027-02-15');
const cbc = Object.fromEntries((plan as any).grupos['@CBC'].ids.map((id: string) => [id, { estado: 'aprobada', nota: 7 }]));
const base = (m: Progreso['materias'] = {}): Progreso => ({ perfil: { anioIngresoCBC: 2020, incluirCBCEnPromedio: true }, materias: { ...cbc, ...m } });

describe('correlatividades', () => {
  it('sin CBC todo el Ciclo General está bloqueado', () => {
    const p: Progreso = { perfil: { anioIngresoCBC: 2020, incluirCBCEnPromedio: true }, materias: {} };
    expect(motor.disponibilidad(p, 'ppb', { hoy })).toBe('bloqueada');
    expect(motor.disponibilidad(base(), 'ppb', { hoy })).toBe('disponible');
  });
  it('para cursar alcanza con la correlativa regular; para el final hace falta el final', () => {
    const p = base({ ppb: { estado: 'regular', fechaRegularidad: '2026-07-01' } });
    expect(motor.disponibilidad(p, 'hist', { hoy })).toBe('disponible');
    const p2 = base({ ppb: { estado: 'regular', fechaRegularidad: '2026-07-01' }, hist: { estado: 'regular', fechaRegularidad: '2026-12-01' } });
    expect(motor.disponibilidad(p2, 'hist', { hoy })).toBe('final_bloqueado');
    p2.materias.ppb = { estado: 'aprobada', nota: 8 };
    expect(motor.disponibilidad(p2, 'hist', { hoy })).toBe('habilitada_final');
  });
  it('la regularidad vence a los 2 años', () => {
    const p = base({ ppb: { estado: 'regular', fechaRegularidad: '2024-12-01' } });
    expect(motor.disponibilidad(p, 'ppb', { hoy })).toBe('vencida');
    expect(motor.disponibilidad(p, 'hist', { hoy })).toBe('bloqueada');
  });
  it('TyT Exploración se puede cursar en simultáneo con Psicopatología, pero su final exige el de Psicopatología', () => {
    const p = base({ ppb: { estado: 'aprobada' }, est: { estado: 'aprobada' }, metod: { estado: 'aprobada' }, neuro: { estado: 'aprobada' }, adol: { estado: 'regular', fechaRegularidad: '2026-12-01' } });
    expect(motor.disponibilidad(p, 'tyt1', { hoy })).toBe('bloqueada');
    expect(motor.puedeCursar(p, motor.materia('tyt1'), { hoy, enSimultaneo: new Set(['psicopato']) })).toBe(true);
    p.materias.psicopato = { estado: 'cursando' };
    expect(motor.disponibilidad(p, 'tyt2', { hoy })).toBe('disponible');
    p.materias.psicopato = { estado: 'regular', fechaRegularidad: '2026-12-01' };
    p.materias.tyt1 = { estado: 'regular', fechaRegularidad: '2026-12-01' };
    expect(motor.disponibilidad(p, 'tyt1', { hoy })).toBe('final_bloqueado');
  });
  it('el Ciclo Profesional exige los finales de Procesos Básicos y Freud', () => {
    const p = base({ ppb: { estado: 'regular', fechaRegularidad: '2026-07-01' }, soc: { estado: 'aprobada' }, hist: { estado: 'regular', fechaRegularidad: '2026-07-01' }, freud: { estado: 'aprobada' } });
    expect(motor.disponibilidad(p, 'etica', { hoy })).toBe('bloqueada');
    p.materias.ppb = { estado: 'aprobada' };
    expect(motor.disponibilidad(p, 'etica', { hoy })).toBe('disponible');
  });
  it('la Práctica depende del área', () => {
    const p = base({ ppb: { estado: 'aprobada' }, freud: { estado: 'aprobada' }, jur: { estado: 'regular', fechaRegularidad: '2026-12-01' } });
    p.materias.pp = { estado: 'no_cursada', variante: 'justicia' };
    expect(motor.disponibilidad(p, 'pp', { hoy })).toBe('disponible');
    p.materias.pp = { estado: 'no_cursada', variante: 'clinica' };
    expect(motor.disponibilidad(p, 'pp', { hoy })).toBe('bloqueada');
  });
  it('tesis solo para ingresantes desde 2011', () => {
    expect(motor.disponibilidad({ ...base(), perfil: { anioIngresoCBC: 2008, incluirCBCEnPromedio: true } }, 'tesis', { hoy })).toBe('no_aplica');
    expect(motor.disponibilidad(base(), 'tesis', { hoy })).toBe('bloqueada');
  });
  it('avance cuenta 28 materias y promedio con y sin aplazos', () => {
    const p = base({ ppb: { estado: 'aprobada', nota: 8, aplazos: [2] }, est: { estado: 'aprobada', nota: 6 } });
    const r = motor.resumenAvance(p, hoy);
    expect(r.total).toBe(28);
    expect(r.aprobadas).toBe(2);
    p.perfil.incluirCBCEnPromedio = false;
    const pr = motor.promedio(p);
    expect(pr.sinAplazos).toBe(7);
    expect(pr.conAplazos).toBeCloseTo(16 / 3);
  });
});

describe('ruta, recomendaciones y simulador', () => {
  it('la ruta desde cero llega al egreso', () => {
    const r = calcularRuta(motor, base(), { maxPorCuatri: 4, prioridad: 'rapidez', finalesAlDia: true, inicio: '2027-1C' }, hoy);
    expect(r.sinUbicar).toEqual([]);
    expect(r.egreso).not.toBeNull();
    expect(r.cuatris.length).toBeGreaterThanOrEqual(8);
    for (const c of r.cuatris) expect(c.carga).toBeLessThanOrEqual(4);
    // Psicopatología arranca en un 1er cuatrimestre.
    const ps = r.cuatris.find((c) => c.materias.some((m) => m.id === 'psicopato' && m.parte === 1));
    expect(ps?.cuatri.endsWith('1C')).toBe(true);
  });
  it('recomienda el final que más destraba', () => {
    const p = base({ ppb: { estado: 'regular', fechaRegularidad: '2026-07-01' }, neuro: { estado: 'regular', fechaRegularidad: '2026-07-01' } });
    const recs = recomendar(motor, p, hoy);
    const finales = recs.filter((r) => r.tipo === 'final');
    expect(finales[0].materias[0]).toBe('ppb');
  });
  it('el simulador valida correlativas sin tocar el estado real', () => {
    const real = base();
    const esc = nuevoEscenario('Prueba', real);
    esc.pasos.push({ id: 'a', cuatri: '2027-1C', cursar: [{ materiaId: 'ppb', resultado: 'promocion', nota: 9 }, { materiaId: 'hist', resultado: 'regular' }], finales: [] });
    esc.pasos.push({ id: 'b', cuatri: '2027-2C', cursar: [{ materiaId: 'hist', resultado: 'regular' }], finales: [] });
    const { progreso, validaciones } = aplicarEscenario(motor, esc, hoy);
    expect(validaciones[0].cursar.find((x) => x.materiaId === 'hist')?.ok).toBe(false);
    expect(validaciones[1].cursar[0].ok).toBe(false); // ya quedó regular en el paso 1
    expect(progreso.materias.ppb.estado).toBe('aprobada');
    expect(real.materias.ppb).toBeUndefined();
  });
});

describe('horarios', () => {
  const v1 = JSON.parse(readFileSync('src/data/horarios-ejemplo-v1.json', 'utf8'));
  const v2 = JSON.parse(readFileSync('src/data/horarios-ejemplo.json', 'utf8'));
  it('detecta el cambio de horario de Historia cát. 34', () => {
    const cs = comparar(v1, v2);
    const h = cs.find((c) => c.catedra_id === 34 && c.grupo === '1');
    expect(h?.mensaje).toContain('18:00-19:30 → 19:45-21:15');
    expect(cs.some((c) => c.tipo === 'grupo_nuevo')).toBe(true);
  });
  it('vincula nombres del sitio con el plan', () => {
    const v = crearVinculador(plan as unknown as Plan);
    expect(v('1 - Historia de la Psicología')).toBe('hist');
    expect(v('Teoría y Técnica de Exploración y Diagnóstico Psicológico Módulo II')).toBe('tyt2');
    const sinVinculo = v2.catedras.filter((c: any) => !v(c.materia));
    expect(sinVinculo).toEqual([]);
  });
  it('arma las clases de una comisión con su teórico y detecta choques', () => {
    const cat = v1.catedras.find((c: any) => c.id === 34);
    const cl = clasesDeComision(cat, '1');
    expect(cl.some((k) => k.tipo_bloque === 'Teóricos')).toBe(true);
    const a = cl.map((k) => ({ ...k, materiaId: 'hist', catedraId: 34, etiqueta: 'x' }));
    const b = [{ ...cl[cl.length - 1], materiaId: 'soc', catedraId: 1, etiqueta: 'y' }];
    expect(detectarChoques([...a, ...b]).length).toBeGreaterThan(0);
  });
  it('lee CSV con punto y coma', () => {
    const csv = 'materia;catedra;catedra_id;bloque;grupo;dia;inicio;fin\nPsicología Social;I;5;Comisiones;1;Lunes;10:00;11:30\nPsicología Social;I;5;Comisiones;1;miércoles;10:00;11:30\n';
    const d = desdeFilas(parseCSV(csv));
    expect(d.catedras[0].clases.length).toBe(2);
    expect(d.catedras[0].clases[1].dia).toBe('miercoles');
  });
});
