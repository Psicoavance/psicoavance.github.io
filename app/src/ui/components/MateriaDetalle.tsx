import { useEffect, useState } from 'react';
import { comisionesDe } from '../../horarios/comisiones';
import type { Catedra } from '../../horarios/tipos';
import { DIAS_CORTOS } from '../../horarios/tipos';
import type { EstadoMateria } from '../../domain/types';
import { motor, setRegistro, toggleSeguirCatedra, useEstado } from '../../state';
import { CICLO_CORTO, Estado, fmtFecha, Icono, TIPO, useUI } from '../comun';
import { catedrasPorMateria } from '../horariosUtil';

const ESTADOS: [EstadoMateria, string][] = [['no_cursada', 'No cursada'], ['cursando', 'Cursando'], ['regular', 'Regular / final pendiente'], ['aprobada', 'Aprobada']];

export function MateriaDetalle({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const est = useEstado();
  const { abrirMateria } = useUI();
  const m = motor.materia(id);
  const p = est.progreso;
  const r = p.materias[id] ?? { estado: 'no_cursada' as const };
  const disp = motor.disponibilidad(p, id);
  const vence = motor.venceRegularidad(p, id);
  const cursar = motor.chequear(p, m, 'cursar');
  const final = motor.chequear(p, m, 'final');
  const desbloquea = motor.desbloquea(id);
  const cats = catedrasPorMateria(est.horarios.instalados).get(id) ?? [];
  const novedades = new Set(est.horarios.novedades.map((c) => c.catedra_id));
  const [aplazo, setAplazo] = useState('');

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onCerrar]);

  const nota = (v: string) => setRegistro(id, { nota: v === '' ? null : Math.max(0, Math.min(10, Number(v))) });

  return (
    <>
      <div className="velo" onClick={onCerrar} />
      <aside className="cajon" role="dialog" aria-label={m.nombre}>
        <div className="cab">
          <div className="fila" style={{ alignItems: 'flex-start' }}>
            <div className="espacio">
              <h2>{m.nombre}</h2>
              <div className="fila" style={{ marginTop: 6 }}>
                <Estado d={disp} />
                <span className="etiqueta">{CICLO_CORTO[m.ciclo]}</span>
                <span className="etiqueta">{TIPO[m.tipo]}</span>
                {m.anual && <span className="etiqueta marca">Anual</span>}
                {m.area && <span className="etiqueta">Área {motor.plan.areas[m.area]}</span>}
              </div>
            </div>
            <button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Icono n="cerrar" size={22} /></button>
          </div>
        </div>
        <div className="cuerpo">
          {disp === 'no_aplica' ? (
            <div className="aviso info"><Icono n="info" />{m.tipo === 'tesis' ? 'La tesis es requisito solo para quienes ingresaron al CBC desde 2011.' : 'Este requisito no aplica a tu año de ingreso.'}</div>
          ) : (
            <section className="panel">
              <h3>Mi estado</h3>
              <div className="segmentado" role="group" aria-label="Estado">
                {ESTADOS.map(([v, l]) => (
                  <button key={v} aria-pressed={r.estado === v} onClick={() => setRegistro(id, {
                    estado: v,
                    fechaRegularidad: v === 'regular' ? r.fechaRegularidad ?? new Date().toISOString().slice(0, 10) : r.fechaRegularidad,
                  })}>{l}</button>
                ))}
              </div>
              <div className="grilla" style={{ marginTop: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                {r.estado === 'aprobada' && (
                  <>
                    <label className="campo">Nota final<input type="number" min={0} max={10} step={1} value={r.nota ?? ''} onChange={(e) => nota(e.target.value)} /></label>
                    <label className="campo">Fecha de aprobación<input type="date" value={r.fechaAprobacion ?? ''} onChange={(e) => setRegistro(id, { fechaAprobacion: e.target.value || null })} /></label>
                    <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 }}><input type="checkbox" checked={!!r.promocion} onChange={(e) => setRegistro(id, { promocion: e.target.checked })} />Promocionada</label>
                  </>
                )}
                {(r.estado === 'regular' || r.estado === 'aprobada') && (
                  <label className="campo">Regularizada el<input type="date" value={r.fechaRegularidad ?? ''} onChange={(e) => setRegistro(id, { fechaRegularidad: e.target.value || null })} /></label>
                )}
                {r.estado !== 'no_cursada' && (
                  <label className="campo">Cuatrimestre<input placeholder="2026-1C" value={r.cuatrimestre ?? ''} onChange={(e) => setRegistro(id, { cuatrimestre: e.target.value || null })} /></label>
                )}
                <label className="campo">Inscripciones<input type="number" min={0} max={9} value={r.inscripciones ?? ''} onChange={(e) => setRegistro(id, { inscripciones: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
              </div>
              {r.estado === 'regular' && vence && (
                <p className={disp === 'vencida' ? 'aviso mal' : 'aviso info'} style={{ marginTop: 10 }}>
                  <Icono n="info" />{disp === 'vencida' ? `La regularidad venció el ${fmtFecha(vence)}. Hay que recursar o pedir prórroga.` : `La regularidad vence el ${fmtFecha(vence)} (${motor.reglas.regularidad.vigenciaMeses / 12} años).`}
                </p>
              )}
              {(r.inscripciones ?? 0) >= motor.reglas.inscripcion.maxInscripcionesPorMateria && (
                <p className="aviso ojo" style={{ marginTop: 10 }}><Icono n="alerta" />Llegaste a {motor.reglas.inscripcion.maxInscripcionesPorMateria} inscripciones: la próxima requiere el trámite de cuarta vez (Res. CD 423/01).</p>
              )}
              <div style={{ marginTop: 12 }}>
                <div className="chico tenue">Aplazos en finales de esta materia</div>
                <div className="fila" style={{ marginTop: 6 }}>
                  {(r.aplazos ?? []).map((a, i) => (
                    <button key={i} className="chip" onClick={() => setRegistro(id, { aplazos: (r.aplazos ?? []).filter((_, j) => j !== i) })} aria-label={`Quitar aplazo ${a}`}>{a} ✕</button>
                  ))}
                  <input className="entrada" style={{ width: 70 }} type="number" min={0} max={3} placeholder="nota" value={aplazo} onChange={(e) => setAplazo(e.target.value)} aria-label="Nota del aplazo" />
                  <button className="btn chico" disabled={aplazo === ''} onClick={() => { setRegistro(id, { aplazos: [...(r.aplazos ?? []), Number(aplazo)] }); setAplazo(''); }}>Agregar aplazo</button>
                </div>
              </div>
              {m.tipo === 'electiva' && (
                <label className="fila chico" style={{ marginTop: 12 }}><input type="checkbox" checked={!!r.interes} onChange={(e) => setRegistro(id, { interes: e.target.checked })} />Me interesa (la ruta óptima la prioriza)</label>
              )}
            </section>
          )}

          {m.variantes && (
            <section className="panel">
              <h3>Área de la práctica</h3>
              <select className="entrada" value={r.variante ?? ''} onChange={(e) => setRegistro(id, { variante: e.target.value || null })}>
                <option value="">Sin elegir</option>
                {m.variantes.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
              </select>
              <p className="chico tenue" style={{ marginBottom: 0 }}>Las correlativas cambian según el área. Elegí una para ver las tuyas.</p>
            </section>
          )}

          <section className="panel">
            <h3>Correlativas</h3>
            {m.requiereTodo ? <p className="chico">Requiere todas las materias del plan aprobadas.</p> : (
              <>
                <div className="chico tenue">Para cursar (cursada regular)</div>
                {cursar.length ? cursar.map((c) => <Req key={'c' + c.req.id} c={c} onAbrir={abrirMateria} />) : <p className="chico">Sin correlativas.</p>}
                <div className="chico tenue" style={{ marginTop: 10 }}>Para rendir el final (finales aprobados)</div>
                {final.length ? final.map((c) => <Req key={'f' + c.req.id} c={c} onAbrir={abrirMateria} />) : <p className="chico">Sin correlativas.</p>}
              </>
            )}
            {m.ciclo === 'CFP' && motor.plan.ciclos.CFP.notaIngreso && <p className="chico tenue">{motor.plan.ciclos.CFP.notaIngreso}</p>}
            {m.nota && <p className="aviso info chico" style={{ marginBottom: 0 }}><Icono n="info" />{m.nota}</p>}
            {m.fuente && <p className="chico tenue" style={{ marginBottom: 0 }}>Fuente: {m.fuente}</p>}
          </section>

          <section className="panel">
            <h3>Desbloquea</h3>
            {desbloquea.length ? (
              <div className="chips">
                {desbloquea.map((d) => <button key={d.id} className="chip" onClick={() => abrirMateria(d.id)}>{d.abrev}<Estado d={motor.disponibilidad(p, d.id)} /></button>)}
              </div>
            ) : <p className="chico tenue" style={{ margin: 0 }}>No es correlativa de otras materias.</p>}
          </section>

          <section className="panel">
            <h3>Cátedras y comisiones</h3>
            {!cats.length && <p className="chico tenue" style={{ margin: 0 }}>No hay horarios cargados para esta materia en el período {est.horarios.instalados?.periodo ?? '—'}.</p>}
            {cats.map((c) => <CatedraCard key={c.id} c={c} materiaId={id} nuevo={novedades.has(c.id)} />)}
          </section>
        </div>
      </aside>
    </>
  );
}

function Req({ c, onAbrir }: { c: ReturnType<typeof motor.chequear>[number]; onAbrir: (id: string) => void }) {
  const esMateria = motor.porId.has(c.req.id);
  return (
    <div className="req">
      <span className={`ic ${c.cumple ? 'si' : 'no'}`}>{c.cumple ? '✓' : '✕'}</span>
      {esMateria ? <button onClick={() => onAbrir(c.req.id)}>{c.nombre}</button> : <span>{c.nombre}</span>}
      <span className="etiqueta">{c.cond === 'final' ? 'final aprobado' : 'regular'}</span>
      {c.porSimultaneidad && <span className="etiqueta marca">en simultáneo</span>}
    </div>
  );
}

export function CatedraCard({ c, materiaId, nuevo }: { c: Catedra; materiaId: string; nuevo?: boolean }) {
  const est = useEstado();
  const r = est.progreso.materias[materiaId];
  const elegida = r?.comision?.catedraId === c.id ? r.comision : null;
  const sigue = est.config.catedrasSeguidas.includes(c.id) || !!elegida;
  const comisiones = comisionesDe(c);
  const filas = [...c.clases].sort((a, b) => (a.tipo_bloque === 'Comisiones' ? 1 : 0) - (b.tipo_bloque === 'Comisiones' ? 1 : 0));
  return (
    <div style={{ borderTop: '1px solid var(--linea)', paddingTop: 10, marginTop: 10 }}>
      <div className="fila">
        <b className="espacio">Cátedra {c.catedra} <span className="tenue chico">(n.º {c.id})</span></b>
        {nuevo && <span className="etiqueta marca">Actualizado</span>}
        <button className="btn chico" aria-pressed={sigue} onClick={() => toggleSeguirCatedra(c.id)} disabled={!!elegida}>
          <Icono n="campana" />{sigue ? 'Siguiendo' : 'Seguir'}
        </button>
      </div>
      <div className="tabla-caja" style={{ marginTop: 6 }}>
        <table className="tabla">
          <thead><tr><th>Bloque</th><th>Día</th><th>Horario</th><th>Docente</th><th>Aula / sede</th><th>Vac.</th><th>Oblig.</th></tr></thead>
          <tbody>
            {filas.map((k, i) => (
              <tr key={i} className={elegida && k.tipo_bloque === 'Comisiones' && k.grupo === elegida.comision ? 'elegida' : ''}>
                <td>{k.tipo_bloque === 'Comisiones' ? `Com. ${k.grupo}` : `${k.tipo_bloque === 'Teóricos' ? 'Teórico' : 'Seminario'} ${k.grupo}`}</td>
                <td>{DIAS_CORTOS[k.dia] ?? k.dia}</td>
                <td className="num">{k.inicio}–{k.fin}</td>
                <td>{k.profesor}</td>
                <td>{k.aula || <span className="tenue">a confirmar</span>}</td>
                <td className="num">{k.vacantes}</td>
                <td>{k.obligatorios}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {comisiones.length > 0 && (
        <div className="fila" style={{ marginTop: 8 }}>
          <span className="chico tenue">Elegir comisión:</span>
          {comisiones.map((n) => (
            <button key={n} className="chip" aria-pressed={elegida?.comision === n}
              onClick={() => setRegistro(materiaId, { comision: elegida?.comision === n ? null : { catedraId: c.id, comision: n } })}>{n}</button>
          ))}
        </div>
      )}
    </div>
  );
}
