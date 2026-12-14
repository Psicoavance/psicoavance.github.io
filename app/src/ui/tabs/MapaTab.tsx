import { useMemo, useState } from 'react';
import type { Disponibilidad, Materia } from '../../domain/types';
import { motor, useEstado } from '../../state';
import { COLOR_DISP, ETIQUETA_DISP, Estado, Icono, useUI } from '../comun';

type Filtro = 'todas' | 'cursar' | 'final' | 'aprobadas' | 'bloqueadas' | 'curso';
const FILTROS: [Filtro, string, Disponibilidad[]][] = [
  ['todas', 'Todas', []],
  ['cursar', 'Para cursar', ['disponible']],
  ['final', 'Habilitadas para final', ['habilitada_final']],
  ['curso', 'En curso / regulares', ['cursando', 'habilitada_final', 'final_bloqueado']],
  ['aprobadas', 'Aprobadas', ['aprobada']],
  ['bloqueadas', 'Bloqueadas', ['bloqueada', 'vencida', 'final_bloqueado']],
];

const W = 172, H = 50, GX = 70, GY = 16, PAD = 24, CAB = 46;
const CBC = '@CBC';

interface Nodo { id: string; x: number; y: number; m?: Materia; }

export function MapaTab() {
  const est = useEstado();
  const { abrirMateria } = useUI();
  const p = est.progreso;
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [electivas, setElectivas] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [vista, setVista] = useState<'niveles' | 'grafo'>(() => (localStorage.getItem('mapa-vista') as 'grafo' | null) ?? 'niveles');
  const cambiarVista = (v: 'niveles' | 'grafo') => { setVista(v); setSel(null); try { localStorage.setItem('mapa-vista', v); } catch { /* sin almacenamiento */ } };
  const [zoom, setZoom] = useState(() => (window.innerWidth < 700 ? 0.6 : 1));
  const foco = hover ?? sel;

  const disp = useMemo(() => {
    const d = new Map<string, Disponibilidad>();
    for (const m of motor.plan.materias) d.set(m.id, motor.disponibilidad(p, m.id));
    const cbc = motor.plan.grupos[CBC].ids.every((x) => d.get(x) === 'aprobada');
    d.set(CBC, cbc ? 'aprobada' : motor.plan.grupos[CBC].ids.some((x) => d.get(x) === 'aprobada') ? 'cursando' : 'disponible');
    return d;
  }, [p]);

  // Disposición en columnas como el plan impreso: CBC | Ciclo General por nivel de correlatividad | Ciclo Profesional | electivas.
  const { nodos, aristas, ancho, alto, columnas } = useMemo(() => {
    const visibles = motor.plan.materias.filter((m) => m.ciclo !== 'CBC' && (electivas || (m.tipo !== 'electiva')));
    const nivel = new Map<string, number>();
    const prof = (id: string): number => {
      if (id === CBC) return 0;
      if (nivel.has(id)) return nivel.get(id)!;
      const m = motor.materia(id);
      let n = 1;
      for (const r of m.correlativas) n = Math.max(n, prof(motor.plan.grupos[r.id] ? CBC : r.id) + 1);
      nivel.set(id, n);
      return n;
    };
    const cfg = visibles.filter((m) => m.ciclo === 'CFG' && m.tipo !== 'electiva');
    const maxCFG = Math.max(...cfg.map((m) => prof(m.id)));
    const colDe = (m: Materia) => {
      if (m.tipo === 'electiva') return maxCFG + 2 + (m.ciclo === 'CFG' ? 0 : 1);
      if (m.ciclo === 'CFP') return maxCFG + 1;
      return prof(m.id);
    };
    const cols = new Map<number, Materia[]>();
    for (const m of visibles) { const c = colDe(m); if (!cols.has(c)) cols.set(c, []); cols.get(c)!.push(m); }
    const orden = (m: Materia) => (m.tipo === 'requisito' ? 2 : m.tipo === 'practica' ? 1 : m.tipo === 'tesis' ? 3 : 0);
    const nodos = new Map<string, Nodo>();
    nodos.set(CBC, { id: CBC, x: PAD, y: CAB + PAD });
    let maxFilas = 1;
    for (const [c, ms] of cols) {
      ms.sort((a, b) => orden(a) - orden(b) || (a.area ?? '').localeCompare(b.area ?? ''));
      ms.forEach((m, i) => nodos.set(m.id, { id: m.id, m, x: PAD + c * (W + GX), y: CAB + PAD + i * (H + GY) }));
      maxFilas = Math.max(maxFilas, ms.length);
    }
    const aristas: { de: string; a: string; simul: boolean }[] = [];
    for (const m of visibles) {
      let reqs = m.correlativas;
      if (m.variantes) reqs = m.variantes.find((v) => v.id === (p.materias[m.id]?.variante ?? 'clinica'))?.correlativas ?? [];
      for (const r of reqs) {
        const de = motor.plan.grupos[r.id] ? CBC : r.id;
        if (nodos.has(de)) aristas.push({ de, a: m.id, simul: !!m.simultaneas?.includes(r.id) });
      }
    }
    const nCols = Math.max(...cols.keys()) + 1;
    const columnas = [
      { x: PAD, w: W, t: 'CBC' },
      { x: PAD + (W + GX), w: maxFCGw(maxCFG), t: 'Ciclo de Formación General' },
      { x: PAD + (maxCFG + 1) * (W + GX), w: W, t: 'Ciclo de Formación Profesional' },
      ...(electivas ? [{ x: PAD + (maxCFG + 2) * (W + GX), w: W, t: 'Electivas Ciclo General' }, { x: PAD + (maxCFG + 3) * (W + GX), w: W, t: 'Electivas Ciclo Profesional' }] : []),
    ];
    return { nodos, aristas, ancho: PAD * 2 + nCols * (W + GX) - GX, alto: CAB + PAD * 2 + maxFilas * (H + GY), columnas };
  }, [electivas, p.materias]);

  const relacion = useMemo(() => {
    if (!foco) return null;
    const antes = foco === CBC ? new Set<string>() : motor.requiereTotal(foco);
    if (foco !== CBC && motor.plan.materias.find((m) => m.id === foco)?.correlativas.some((r) => r.id === CBC)) antes.add(CBC);
    for (const x of [...antes]) if (motor.plan.grupos[CBC].ids.includes(x)) { antes.delete(x); antes.add(CBC); }
    const despues = foco === CBC ? new Set(motor.plan.materias.filter((m) => m.correlativas.some((r) => r.id === CBC)).flatMap((m) => [m.id, ...motor.desbloqueaTotal(m.id)])) : motor.desbloqueaTotal(foco);
    return { antes, despues };
  }, [foco]);

  const pasaFiltro = (id: string) => {
    const f = FILTROS.find((x) => x[0] === filtro)!;
    return !f[2].length || f[2].includes(disp.get(id)!);
  };
  const cuenta = (f: Disponibilidad[]) => motor.plan.materias.filter((m) => m.ciclo !== 'CBC' && (electivas || m.tipo !== 'electiva') && (!f.length || f.includes(disp.get(m.id)!))).length;

  const opacidad = (id: string) => {
    if (relacion) return id === foco || relacion.antes.has(id) || relacion.despues.has(id) ? 1 : 0.18;
    return pasaFiltro(id) ? 1 : 0.22;
  };

  const sm = sel && sel !== CBC ? motor.materia(sel) : null;

  return (
    <div>
      <div className="encabezado">
        <div>
          <h1>Mapa de Correlatividades</h1>
          <p>Para <b>cursar</b> alcanza con tener las correlativas regulares; para <b>rendir el final</b> hacen falta sus finales aprobados. Tocá una materia para ver su cadena: qué necesita antes y qué destraba después.</p>
        </div>
        <div className="segmentado" role="group" aria-label="Formato del mapa">
          <button aria-pressed={vista === 'niveles'} onClick={() => cambiarVista('niveles')}>Por niveles</button>
          <button aria-pressed={vista === 'grafo'} onClick={() => cambiarVista('grafo')}>Grafo</button>
        </div>
      </div>
      {vista === 'niveles' ? (
        <>
          <div className="fila" style={{ marginBottom: 10 }}>
            <div className="chips">
              {FILTROS.map(([f, l, ds]) => <button key={f} className="chip" aria-pressed={filtro === f} onClick={() => { setFiltro(f); setSel(null); }}>{l}<span className="n">{cuenta(ds)}</span></button>)}
            </div>
            <span className="espacio" />
            <label className="fila chico"><input type="checkbox" checked={electivas} onChange={(e) => setElectivas(e.target.checked)} />Mostrar electivas</label>
          </div>
          <Niveles disp={disp} electivas={electivas} sel={sel} setSel={setSel} pasaFiltro={pasaFiltro} />
        </>
      ) : (<>
      <div className="encabezado" style={{ marginTop: -6 }}>
        <span />
        <div className="fila">
          <button className="btn chico" onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))} aria-label="Alejar"><Icono n="menos" /></button>
          <span className="chico num" style={{ minWidth: 40, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
          <button className="btn chico" onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))} aria-label="Acercar"><Icono n="mas" /></button>
        </div>
      </div>
      <div className="fila" style={{ marginBottom: 10 }}>
        <div className="chips">
          {FILTROS.map(([f, l, ds]) => <button key={f} className="chip" aria-pressed={filtro === f} onClick={() => { setFiltro(f); setSel(null); }}>{l}<span className="n">{cuenta(ds)}</span></button>)}
        </div>
        <span className="espacio" />
        <label className="fila chico"><input type="checkbox" checked={electivas} onChange={(e) => setElectivas(e.target.checked)} />Mostrar electivas</label>
      </div>

      <div className="mapa-caja" onClick={() => setSel(null)}>
        <svg width={ancho * zoom} height={alto * zoom} viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label="Mapa de correlatividades del plan">
          <defs>
            {['#b9b0b6', '#217a4b', '#8a1a5b', '#1d63a8'].map((c) => (
              <marker key={c} id={`f${c.slice(1)}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill={c} /></marker>
            ))}
          </defs>
          {columnas.map((c) => (
            <g key={c.t}>
              <rect x={c.x - 10} y={8} width={c.w + 20} height={alto - 16} rx={10} fill="#f6f3f5" />
              <text x={c.x + c.w / 2} y={30} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#6b6168" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>{c.t}</text>
            </g>
          ))}
          {aristas.map((e, i) => {
            const a = nodos.get(e.de)!, b = nodos.get(e.a)!;
            const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x - 2, y2 = b.y + H / 2;
            const ok = disp.get(e.de) === 'aprobada' || (e.de !== CBC && ['regular'].includes(motor.estadoEfectivo(p, e.de)));
            const necesita = !!relacion && (e.a === foco || relacion.antes.has(e.a)) && relacion.antes.has(e.de);
            const destraba = !!relacion && (e.de === foco || relacion.despues.has(e.de)) && relacion.despues.has(e.a);
            const enFoco = necesita || destraba;
            const color = necesita ? '#1d63a8' : destraba ? '#8a1a5b' : ok ? '#217a4b' : '#b9b0b6';
            const op = relacion ? (enFoco ? 1 : 0.07) : pasaFiltro(e.a) || pasaFiltro(e.de) ? 0.75 : 0.15;
            const dx = Math.max(30, (x2 - x1) / 2);
            return <path key={i} className="arista" d={`M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`} stroke={color} strokeWidth={enFoco ? 2.2 : 1.3} strokeDasharray={e.simul ? '5 4' : undefined} opacity={op} markerEnd={`url(#f${color.slice(1)})`} />;
          })}
          {[...nodos.values()].map((n) => {
            const d = disp.get(n.id)!;
            const [fg, bg] = COLOR_DISP[d];
            const titulo = n.id === CBC ? 'CBC completo' : n.m!.abrev;
            const sub = n.id === CBC ? `${motor.plan.grupos[CBC].ids.filter((x) => disp.get(x) === 'aprobada').length}/6 aprobadas` : ETIQUETA_DISP[d] + (n.m!.anual ? ' · anual' : '');
            const nota = n.id !== CBC ? p.materias[n.id]?.nota : null;
            const lineas = partir(titulo, 24);
            const resaltado = foco === n.id;
            return (
              <g key={n.id} className="nodo" transform={`translate(${n.x},${n.y})`} opacity={opacidad(n.id)}
                onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}
                onClick={(ev) => { ev.stopPropagation(); setSel(n.id === sel ? null : n.id); }}
                onDoubleClick={() => n.id !== CBC && abrirMateria(n.id)}
                tabIndex={0} role="button" aria-label={`${titulo}: ${sub}`}
                onKeyDown={(ev) => { if (ev.key === 'Enter') { if (n.id !== CBC) abrirMateria(n.id); } }}>
                <rect width={W} height={H} rx={8} fill={bg} stroke={resaltado ? '#231c21' : fg} strokeWidth={resaltado ? 2.4 : 1.4} strokeDasharray={n.m && (n.m.tipo === 'requisito' || n.m.tipo === 'tesis') ? '5 3' : undefined} />
                <rect width={5} height={H} rx={2} fill={fg} />
                {lineas.map((l, i) => <text key={i} x={12} y={lineas.length === 1 ? 21 : 16 + i * 13} fontSize="11.5" fontWeight="650" fill="#231c21">{l}</text>)}
                <text x={12} y={H - 8} fontSize="10" fill={fg} fontWeight="600">{sub}</text>
                {nota != null && <text x={W - 8} y={H - 8} fontSize="11" textAnchor="end" fontWeight="700" fill={fg}>{nota}</text>}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="leyenda">
        {(['aprobada', 'habilitada_final', 'final_bloqueado', 'cursando', 'disponible', 'bloqueada', 'vencida'] as Disponibilidad[]).map((d) => (
          <span key={d}><i style={{ background: COLOR_DISP[d][1], border: `1.5px solid ${COLOR_DISP[d][0]}` }} />{ETIQUETA_DISP[d]}</span>
        ))}
        <span><svg width="26" height="8"><path d="M0 4h26" stroke="#8a8288" strokeDasharray="5 4" /></svg>se puede cursar en simultáneo</span>
        <span><i style={{ background: '#1d63a8' }} />lo que necesita</span>
        <span><i style={{ background: '#8a1a5b' }} />lo que destraba</span>
      </div>
      <p className="chico tenue">Para cursar cualquier materia del Ciclo Profesional además rigen los finales de Procesos Psicológicos Básicos y Psicoanálisis: Freud (no se dibujan para no tapar el mapa). La Práctica Profesional muestra las correlativas del área elegida (Clínica si no elegiste).</p>

      {sm && (
        <div className="panel info-mapa" style={{ marginTop: 12 }}>
          <div className="fila">
            <b className="espacio">{sm.nombre}</b>
            <Estado d={disp.get(sm.id)!} />
            <button className="btn primario chico" onClick={() => abrirMateria(sm.id)}>Ver detalle</button>
          </div>
          <p className="chico" style={{ margin: '8px 0 0' }}>
            Necesita: {motor.chequear(p, sm, 'cursar').map((c) => `${c.cumple ? '✓' : '✕'} ${c.nombre}`).join(' · ') || 'nada'}<br />
            Destraba: {motor.desbloquea(sm.id).map((m) => m.abrev).join(', ') || 'ninguna'}
          </p>
        </div>
      )}
      </>)}
    </div>
  );
}

function maxFCGw(maxCFG: number) {
  return maxCFG * (W + GX) - GX;
}

function partir(s: string, n: number): string[] {
  if (s.length <= n) return [s];
  const pal = s.split(' ');
  const out: string[] = [''];
  for (const w of pal) {
    if ((out[out.length - 1] + ' ' + w).trim().length > n && out.length < 2) out.push(w);
    else out[out.length - 1] = (out[out.length - 1] + ' ' + w).trim();
  }
  if (out[1] && out[1].length > n) out[1] = out[1].slice(0, n - 1) + '…';
  return out;
}

// ---------- Vista "Por niveles": cada fila es un escalón de correlatividad; al tocar una materia se ve su cadena. ----------
function Niveles({ disp, electivas, sel, setSel, pasaFiltro }: {
  disp: Map<string, Disponibilidad>; electivas: boolean; sel: string | null; setSel: (id: string | null) => void; pasaFiltro: (id: string) => boolean;
}) {
  const est = useEstado();
  const { abrirMateria } = useUI();
  const p = est.progreso;

  const filas = useMemo(() => {
    const nivel = new Map<string, number>();
    const prof = (id: string): number => {
      if (nivel.has(id)) return nivel.get(id)!;
      const m = motor.materia(id);
      let n = 1;
      for (const r of m.correlativas) if (!motor.plan.grupos[r.id] && motor.materia(r.id).ciclo !== 'CBC') n = Math.max(n, prof(r.id) + 1);
      nivel.set(id, n);
      return n;
    };
    const out: { titulo: string; nota: string; ms: Materia[] }[] = [];
    const cbc = motor.plan.materias.filter((m) => m.ciclo === 'CBC');
    out.push({ titulo: 'CBC', nota: 'Las 6 materias habilitan todo el Ciclo General.', ms: cbc });
    const cfg = motor.plan.materias.filter((m) => m.ciclo === 'CFG' && m.tipo !== 'electiva');
    const max = Math.max(...cfg.map((m) => prof(m.id)));
    const notas = ['Se cursan con el CBC aprobado.', 'Necesitan materias del primer escalón.', 'Necesitan el segundo escalón.', 'Necesitan el tercer escalón.', 'Necesitan el cuarto escalón.'];
    for (let n = 1; n <= max; n++) out.push({ titulo: `Ciclo General · escalón ${n}`, nota: notas[n - 1] ?? '', ms: cfg.filter((m) => prof(m.id) === n) });
    out.push({ titulo: 'Ciclo Profesional', nota: 'Además de sus correlativas, piden los finales de Procesos Psicológicos Básicos y Freud.', ms: motor.plan.materias.filter((m) => m.ciclo === 'CFP' && (m.tipo === 'obligatoria' || m.tipo === 'practica')) });
    if (electivas) {
      out.push({ titulo: 'Electivas del Ciclo General', nota: 'Hay que aprobar 2.', ms: motor.plan.materias.filter((m) => m.tipo === 'electiva' && m.ciclo === 'CFG') });
      out.push({ titulo: 'Electivas del Ciclo Profesional', nota: 'Hay que aprobar 3 (una puede ser otra Práctica).', ms: motor.plan.materias.filter((m) => m.tipo === 'electiva' && m.ciclo === 'CFP') });
    }
    out.push({ titulo: 'Para recibirte', nota: 'Requisitos de egreso.', ms: motor.plan.materias.filter((m) => m.tipo === 'tesis') });
    return out;
  }, [electivas]);

  const cadena = useMemo(() => {
    if (!sel) return null;
    const antes = motor.requiereTotal(sel);
    const despues = motor.desbloqueaTotal(sel);
    return { antes, despues };
  }, [sel]);

  const m = sel ? motor.materia(sel) : null;

  return (
    <div className="niveles">
      {m && cadena && <Cadena m={m} disp={disp} onSel={setSel} onAbrir={abrirMateria} />}
      {filas.map((f) => (
        <section key={f.titulo} className="nivel">
          <div className="nivel-cab"><h3>{f.titulo}</h3><span className="chico tenue">{f.nota}</span></div>
          <div className="nivel-grilla">
            {f.ms.map((x) => {
              const d = disp.get(x.id)!;
              const reqs = x.correlativas.filter((r) => !motor.plan.grupos[r.id]);
              const enCadena = !cadena || x.id === sel || cadena.antes.has(x.id) || cadena.despues.has(x.id);
              const rol = cadena ? (x.id === sel ? 'foco' : cadena.antes.has(x.id) ? 'antes' : cadena.despues.has(x.id) ? 'despues' : '') : '';
              const atenuada = cadena ? !enCadena : !pasaFiltro(x.id);
              const nota = p.materias[x.id]?.nota;
              const destraba = motor.desbloquea(x.id).filter((y) => y.tipo !== 'electiva').length;
              return (
                <button key={x.id} className={`mat-card ${rol}`} style={{ opacity: atenuada ? 0.28 : 1, borderLeftColor: COLOR_DISP[d][0] }}
                  onClick={() => setSel(x.id === sel ? null : x.id)} onDoubleClick={() => abrirMateria(x.id)} aria-pressed={x.id === sel}>
                  <span className="fila" style={{ gap: 6, alignItems: 'flex-start' }}>
                    <b className="espacio">{x.abrev}</b>
                    {nota != null && <span className="num" style={{ fontWeight: 800, color: COLOR_DISP[d][0] }}>{nota}</span>}
                  </span>
                  <span className="fila" style={{ gap: 4 }}>
                    <Estado d={d} />
                    {x.anual && <span className="etiqueta marca">Anual</span>}
                  </span>
                  {reqs.length > 0 && (
                    <span className="mini-reqs">
                      {reqs.map((r) => {
                        const ok = motor.cumpleId(p, r.id, 'regular', new Date());
                        const simul = x.simultaneas?.includes(r.id);
                        return <span key={r.id} className={ok ? 'ok' : 'no'} title={simul ? 'se puede cursar en simultáneo' : undefined}>{ok ? '✓' : simul ? '⇄' : '✕'} {motor.materia(r.id).abrev}</span>;
                      })}
                    </span>
                  )}
                  {x.variantes && <span className="mini-reqs"><span className="tenue">Correlativas según el área</span></span>}
                  {destraba > 0 && <span className="chico tenue">Destraba {destraba}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function Cadena({ m, disp, onSel, onAbrir }: { m: Materia; disp: Map<string, Disponibilidad>; onSel: (id: string | null) => void; onAbrir: (id: string) => void }) {
  // Agrupa las correlativas por distancia: lo inmediato primero.
  const capas = (inicio: string, hacia: 'antes' | 'despues') => {
    const out: string[][] = [];
    let frente = [inicio];
    const visto = new Set([inicio]);
    while (frente.length) {
      const sig: string[] = [];
      for (const id of frente) {
        const vecinos = hacia === 'antes'
          ? motor.materia(id).correlativas.flatMap((r) => (motor.plan.grupos[r.id] ? [] : [r.id]))
          : motor.desbloquea(id).filter((x) => x.tipo !== 'electiva').map((x) => x.id);
        for (const v of vecinos) if (!visto.has(v)) { visto.add(v); sig.push(v); }
      }
      if (sig.length) out.push(sig);
      frente = sig;
    }
    return hacia === 'antes' ? out.reverse() : out;
  };
  const antes = capas(m.id, 'antes');
  const despues = capas(m.id, 'despues');
  const electivas = motor.desbloquea(m.id).filter((x) => x.tipo === 'electiva').length;
  const chip = (id: string) => {
    const d = disp.get(id)!;
    return <button key={id} className="chip" style={{ borderColor: COLOR_DISP[d][0], background: COLOR_DISP[d][1] }} onClick={() => onSel(id)}>{motor.materia(id).abrev}</button>;
  };
  return (
    <section className="panel cadena" aria-live="polite">
      <div className="fila">
        <h3 className="espacio" style={{ margin: 0 }}>Cadena de {m.nombre}</h3>
        <button className="btn primario chico" onClick={() => onAbrir(m.id)}>Ver detalle</button>
        <button className="cerrar" onClick={() => onSel(null)} aria-label="Cerrar cadena"><Icono n="cerrar" size={20} /></button>
      </div>
      <div className="cadena-flujo">
        <div className="cadena-col">
          <div className="chico tenue">Necesita antes</div>
          {antes.length ? antes.map((c, i) => <div key={i} className="chips">{c.map(chip)}</div>) : <span className="chico">Solo el CBC</span>}
        </div>
        <div className="cadena-flecha" aria-hidden="true">→</div>
        <div className="cadena-col centro">
          <span className="chip" aria-pressed="true">{m.abrev}</span>
          <Estado d={disp.get(m.id)!} />
        </div>
        <div className="cadena-flecha" aria-hidden="true">→</div>
        <div className="cadena-col">
          <div className="chico tenue">Después destraba</div>
          {despues.length ? despues.map((c, i) => <div key={i} className="chips">{c.map(chip)}</div>) : <span className="chico">Ninguna obligatoria</span>}
          {electivas > 0 && <span className="chico tenue">y {electivas} electiva{electivas > 1 ? 's' : ''}</span>}
        </div>
      </div>
    </section>
  );
}
