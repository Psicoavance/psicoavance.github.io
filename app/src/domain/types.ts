// Modelo de datos del plan, las reglas y el progreso del alumno.

export type Ciclo = 'CBC' | 'CFG' | 'CFP';
export type TipoMateria = 'obligatoria' | 'electiva' | 'practica' | 'requisito' | 'tesis';
/** 'regular' = cursada aprobada y vigente; 'final' = final aprobado. */
export type Condicion = 'regular' | 'final';

export interface Requisito {
  /** id de materia o de grupo (p. ej. "@CBC"). */
  id: string;
  /** Si falta, se usa la regla general de reglas.json. */
  cond?: Condicion;
}

export interface Variante {
  id: string;
  nombre: string;
  correlativas: Requisito[];
}

export interface Materia {
  id: string;
  nombre: string;
  abrev: string;
  ciclo: Ciclo;
  tipo: TipoMateria;
  anual: boolean;
  cargaHoraria: number | null;
  area?: string;
  alias?: string[];
  /** Correlativas para cursar. */
  correlativas: Requisito[];
  /** Correlativas para rendir final. Si falta, son las mismas que para cursar, con la condición de final. */
  correlativasFinal?: Requisito[];
  /** Materias correlativas que se pueden cursar en simultáneo (excepción de la ordenanza). */
  simultaneas?: string[];
  /** Práctica Profesional: las correlativas dependen del área elegida. */
  variantes?: Variante[];
  requiereTodo?: boolean;
  nota?: string;
  fuente?: string;
}

export interface Plan {
  id: string;
  nombre: string;
  facultad: string;
  fuentes: { nombre: string; url: string }[];
  grupos: Record<string, { nombre: string; ids: string[] }>;
  ciclos: Record<Ciclo, { nombre: string; requisitosIngreso?: Requisito[]; notaIngreso?: string }>;
  areas: Record<string, string>;
  materias: Materia[];
}

export interface Reglas {
  correlatividad: { paraCursar: Condicion; paraRendirFinal: Condicion; fuente: string };
  regularidad: { vigenciaMeses: number; mesasMaximas: number; fuente: string };
  inscripcion: {
    maxMaterias: number; maxMateriasAvanzado: number; umbralAvanzado: number;
    cuentanFinalesAdeudados: boolean; anualNoCuentaEn2C: boolean; maxInscripcionesPorMateria: number; fuente: string;
  };
  permanencia: { maxAplazosPorcentaje: number; maxAplazos: number; minAprobadasCada2Anios: number; plazoMaximoAnios: number; fuente: string };
  notas: { aprobacion: number; promocion: number; escala: [number, number]; fuente: string };
  electivas: { desde2001: { CFG: number; CFP: number }; antes2001: { total: number }; fuente: string };
  idioma: { aplicaDesdeIngreso: number; fuente: string };
  tesis: { aplicaDesdeIngreso: number; plazoMesesTrasUltimoFinal: number; fuente: string };
}

/** Lo que marca el alumno. */
export type EstadoMateria = 'no_cursada' | 'cursando' | 'regular' | 'aprobada';

export interface ComisionElegida {
  catedraId: number;
  /** Número de comisión (bloque Comisiones). */
  comision?: string;
}

export interface RegistroMateria {
  estado: EstadoMateria;
  nota?: number | null;
  /** Fecha en que se regularizó (ISO yyyy-mm-dd). */
  fechaRegularidad?: string | null;
  /** Fecha del final aprobado o de la promoción. */
  fechaAprobacion?: string | null;
  /** Cuatrimestre de cursada, p. ej. "2026-1C". */
  cuatrimestre?: string | null;
  /** Notas de finales desaprobados (aplazos). */
  aplazos?: number[];
  inscripciones?: number;
  promocion?: boolean;
  variante?: string | null;
  comision?: ComisionElegida | null;
  interes?: boolean;
}

export interface Perfil {
  nombre?: string;
  anioIngresoCBC: number;
  /** Año de inicio en la facultad (para el plazo de 10 años). */
  anioInicioCarrera?: number;
  incluirCBCEnPromedio: boolean;
}

export interface Progreso {
  perfil: Perfil;
  materias: Record<string, RegistroMateria>;
}

/** Estado derivado de la ordenanza para mostrar en el mapa y en las listas. */
export type Disponibilidad =
  | 'aprobada'
  | 'habilitada_final'   // regular y con correlativas para final cumplidas
  | 'final_bloqueado'    // regular, pero falta algún final correlativo
  | 'cursando'
  | 'disponible'         // puede cursarse
  | 'bloqueada'
  | 'vencida'            // la regularidad venció: hay que recursar
  | 'no_aplica';         // p. ej. tesis para ingresantes previos a 2011

export interface ChequeoRequisito {
  req: Requisito;
  cond: Condicion;
  nombre: string;
  cumple: boolean;
  /** true si se cumple solo por la excepción de cursada simultánea. */
  porSimultaneidad?: boolean;
}
