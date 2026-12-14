import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Disponibilidad } from '../domain/types';

export type Solapa = 'mapa' | 'materias' | 'horarios' | 'calendario' | 'avance' | 'simulador' | 'carrera';

export interface UI {
  abrirMateria: (id: string) => void;
  irA: (s: Solapa) => void;
  abrirImportar: () => void;
}
export const UICtx = createContext<UI>({ abrirMateria: () => {}, irA: () => {}, abrirImportar: () => {} });
export const useUI = () => useContext(UICtx);

export const ETIQUETA_DISP: Record<Disponibilidad, string> = {
  aprobada: 'Aprobada',
  habilitada_final: 'Final habilitado',
  final_bloqueado: 'Final trabado',
  cursando: 'Cursando',
  disponible: 'Para cursar',
  bloqueada: 'Bloqueada',
  vencida: 'Cursada vencida',
  no_aplica: 'No aplica',
};

export const COLOR_DISP: Record<Disponibilidad, [string, string]> = {
  aprobada: ['#217a4b', '#e5f4ec'],
  habilitada_final: ['#1d63a8', '#e4eef9'],
  final_bloqueado: ['#9a5b00', '#fbf0dc'],
  cursando: ['#6a3fa0', '#efe8f8'],
  disponible: ['#0b7a78', '#def3f2'],
  bloqueada: ['#8a8288', '#f3f1f2'],
  vencida: ['#b3261e', '#fbe5e3'],
  no_aplica: ['#b5adb2', '#faf9f9'],
};

export const CICLO_CORTO: Record<string, string> = { CBC: 'CBC', CFG: 'Ciclo General', CFP: 'Ciclo Profesional' };
export const TIPO: Record<string, string> = { obligatoria: 'Obligatoria', electiva: 'Electiva', practica: 'Práctica', requisito: 'Requisito', tesis: 'Tesis' };

export function Estado({ d }: { d: Disponibilidad }) {
  return <span className={`estado e-${d}`}>{ETIQUETA_DISP[d]}</span>;
}

export function fmtNota(n: number | null | undefined, dec = 2) {
  return n == null ? '—' : n.toLocaleString('es-AR', { maximumFractionDigits: dec, minimumFractionDigits: dec > 0 && n % 1 ? 1 : 0 });
}

export function fmtFecha(iso?: string | null | Date) {
  if (!iso) return '—';
  const d = iso instanceof Date ? iso : new Date(String(iso).length <= 10 ? iso + 'T00:00:00' : iso);
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function haceCuanto(iso?: string | null) {
  if (!iso) return 'nunca';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'recién';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return fmtFecha(iso);
}

const P: Record<string, ReactNode> = {
  mapa: <><circle cx="5" cy="6" r="2.2" /><circle cx="19" cy="6" r="2.2" /><circle cx="12" cy="18" r="2.2" /><path d="M7 7l4 9M17 7l-4 9M7.2 6h9.6" /></>,
  materias: <><path d="M4 5h16M4 12h16M4 19h10" /></>,
  horarios: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></>,
  avance: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  simulador: <><path d="M5 4l14 8-14 8z" /></>,
  carrera: <><path d="M4 19c4 0 4-6 8-6s4-6 8-6" /><circle cx="4" cy="19" r="1.6" /><circle cx="20" cy="7" r="1.6" /></>,
  calendario: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  compartir: <><circle cx="6" cy="12" r="2.3" /><circle cx="18" cy="6" r="2.3" /><circle cx="18" cy="18" r="2.3" /><path d="M8 11l8-4M8 13l8 4" /></>,
  grupo: <><circle cx="9" cy="8" r="3" /><path d="M3 19c.8-3.5 3.2-5 6-5s5.2 1.5 6 5" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14c2.6 0 4.4 1.4 5 4" /></>,
  izq: <><path d="M15 5l-7 7 7 7" /></>,
  der: <><path d="M9 5l7 7-7 7" /></>,
  ajustes: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1-4 4-6 7-6s6 2 7 6" /></>,
  cerrar: <><path d="M6 6l12 12M18 6L6 18" /></>,
  refrescar: <><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" /></>,
  alerta: <><path d="M12 3l9.5 17h-19z" /><path d="M12 10v4M12 17.5v.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  mas: <><path d="M12 5v14M5 12h14" /></>,
  menos: <><path d="M5 12h14" /></>,
  bajar: <><path d="M12 4v12M6 11l6 6 6-6M4 20h16" /></>,
  subir: <><path d="M12 20V8M6 13l6-6 6 6M4 4h16" /></>,
  copiar: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  borrar: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
  campana: <><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  estrella: <><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></>,
};

export function Icono({ n, size }: { n: keyof typeof P | string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[n]}
    </svg>
  );
}

export function Barra({ v, color }: { v: number; color?: string }) {
  return <div className="barra" role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: color }} /></div>;
}

export function descargar(nombre: string, texto: string, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Confirmación en dos toques (sin diálogos nativos, que algunos entornos bloquean).
export function BotonConfirmar({ texto, pregunta, onOk }: { texto: string; pregunta: string; onOk: () => void }) {
  const [armado, setArmado] = useState(false);
  useEffect(() => { if (!armado) return; const t = setTimeout(() => setArmado(false), 4000); return () => clearTimeout(t); }, [armado]);
  return <button className={armado ? 'btn primario' : 'btn'} onClick={() => { if (armado) { setArmado(false); onOk(); } else setArmado(true); }}>{armado ? pregunta + ' Tocá de nuevo' : texto}</button>;
}
