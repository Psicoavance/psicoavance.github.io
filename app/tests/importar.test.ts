import { describe, expect, it } from 'vitest';
import plan from '../src/data/plan-1985.json';
import reglas from '../src/data/reglas.json';
import { Motor } from '../src/domain/motor';
import type { Plan, Reglas } from '../src/domain/types';
import { interpretarTexto } from '../src/domain/importar';

const motor = new Motor(plan as unknown as Plan, reglas as unknown as Reglas);

describe('importar estado académico', () => {
  it('lee una historia académica pegada', () => {
    const texto = `HISTORIA ACADÉMICA
Materia	Fecha	Nota	Resultado
Introducción al Pensamiento Científico	10/12/2021	8 (ocho)	Aprobado
Psicología	05/07/2021	7	Aprobado
Procesos Psicológicos Básicos	20/07/2022	8	Aprobado
Estadística	01/03/2022	2 (dos)	Insuficiente
Estadística	12/12/2022	6 (seis)	Aprobado
Psicología Social	25/07/2022	9	Promocionado
Psicoanálisis: Freud	27/02/2023	8	Aprobado
Metodología de la Investigación	01/03/2025		Regular
Psicología del Desarrollo: Adolescencia	05/12/2025	Regular
Teoría y Técnica de Grupos	2026	Cursando
Teoría y Técnica de Exploración y Diagnóstico Psicológico Módulo II	15/12/2025	Regular
Psicología Política	01/07/2023	9	Aprobado
Psicopatología Infanto-Juvenil	01/07/2024	7	Aprobado
Materia rara 123	01/01/2024	7	Aprobado`;
    const { filas, sinReconocer } = interpretarTexto(texto, motor);
    const por = Object.fromEntries(filas.map((f) => [f.materiaId, f]));
    expect(por['cbc-ipc'].nota).toBe(8);
    expect(por['cbc-psi'].estado).toBe('aprobada');
    expect(por['est']).toMatchObject({ estado: 'aprobada', nota: 6, aplazos: [2], fecha: '2022-12-12' });
    expect(por['soc'].nota).toBe(9);
    expect(por['metod'].estado).toBe('regular');
    expect(por['metod'].fecha).toBe('2025-03-01');
    expect(por['grupos'].estado).toBe('cursando');
    expect(por['tyt2'].estado).toBe('regular');
    expect(por['e-pol'].nota).toBe(9);
    expect(por['e-pij'].estado).toBe('aprobada');
    expect(por['psicopato']).toBeUndefined();
    expect(sinReconocer.some((l) => l.includes('Materia rara'))).toBe(true);
  });
  it('lee un CSV simple', () => {
    const csv = 'materia;estado;nota;fecha\nNeurofisiología;aprobada;5;18/07/2023\nPsicología del Aprendizaje;aprobada;7,5;20/02/2023';
    const { filas } = interpretarTexto(csv, motor);
    expect(filas.map((f) => [f.materiaId, f.nota])).toEqual([['apr', 7.5], ['neuro', 5]]);
  });
});
