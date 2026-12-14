import { useMemo, useState } from 'react';
import { etiqueta, proximoCuatri, siguiente } from '../../domain/cuatrimestres';
import { aplicarEscenario, clonar, nuevasHabilitadas, nuevoEscenario, type Escenario, type Paso, type ResultadoCursada } from '../../domain/simulador';
import { clasesDeComision, comisionesDe, detectarChoques, type ClaseUbicada } from '../../horarios/comisiones';
import { getEstado, motor, setEscenarios, useEstado } from '../../state';
import { fmtNota, Icono, useUI } from '../comun';
import { catedrasPorMateria, catedraPorId } from '../horariosUtil';
import { Semana } from './HorariosTab';

export function SimuladorTab() {
  const est = useEstado();
  const { abrirMateria } = useUI();
  const [selId, setSelId] = useState<string | null>(est.escenarios[0]?.id ?? null);
  const esc = est.escenarios.find((e) => e.id === selId) ?? null;

  const guardar = (e: Escenario) => setEscenarios(getEstado().escenarios.map((x) => (x.id === e.id ? e : x)));
  const crear = (base = est.progreso, nombre = `Escenario ${est.escenarios.length + 1}`) => {
    const e = nuevoEscenario(nombre, base);
    e.pasos.push({ id: crypto.randomUUID(), cuatri: proximoCuatri(), cursar: [], finales: [] });
    setEscenarios([...est.escenarios, e]);
    setSelId(e.id);
  };

  return (
    <div>
      <div className="encabezado">
        <div>
          <h1>Simulador de Carrera</h1>
          <p>Probá qué pasa si cursás, regularizás o rendís ciertas materias. Cada escenario parte de una copia de tu estado real y nunca lo modifica.</p>
        </div>
        <div className="fila">
          <button className="btn primario" onClick={() => crear()}><Icono n="mas" />Nuevo desde mi estado</button>
        </div>
      </div>
      {est.escenarios.length > 0 && (
        <div className="chips" style={{ marginBottom: 14 }}>
          {est.escenarios.map((e) => <button key={e.id} className="chip" aria-pressed={e.id === selId} onClick={() => setSelId(e.id)}>{e.nombre}</button>)}
        </div>
      )}
      {!esc ? (
        <div className="panel vacio">No hay escenarios. Creá uno desde tu estado actual, o desde la solapa Mapa de Carrera con “Llevar al simulador”.</div>
      ) : (
        <EditorEscenario key={esc.id} esc={esc} onCambio={guardar} onAbrir={abrirMateria}
          onBorrar={() => { setEscenarios(est.escenarios.filter((x) => x.id !== esc.id)); setSelId(null); }}
          onDuplicar={() => { const c = { ...clonar(esc), id: crypto.randomUUID(), nombre: esc.nombre + ' (copia)' }; setEscenarios([...est.escenarios, c]); setSelId(c.id); }} />
      )}
    </div>
  );
}

function EditorEscenario({ esc, onCambio, onBorrar, onDuplicar, onAbrir }: { esc: Escenario; onCambio: (e: Escenario) => void; onBorrar: () => void; onDuplicar: () => void; onAbrir: (id: string) => void }) {
  const est = useEstado();
  const { progreso: proyectado, validaciones } = useMemo(() => aplicarEscenario(motor, esc), [esc]);
  const antes = motor.resumenAvance(esc.base);
  const despues = motor.resumenAvance(proyectado);
  const pa = motor.promedio(esc.base), pd = motor.promedio(proyectado);
  const nuevas = useMemo(() => nuevasHabilitadas(motor, esc.base, proyectado), [esc, proyectado]);
  const porMateria = catedrasPorMateria(est.horarios.instalados);

  const setPaso = (i: number, p: Paso) => onCambio({ ...esc, pasos: esc.pasos.map((x, j) => (j === i ? p : x)) });
  const estadoAntesDe = (i: number) => aplicarEscenario(motor, { ...esc, pasos: esc.pasos.slice(0, i) }).progreso;

  return (
    <>
      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="fila">
          <input className="entrada" style={{ flex: '1 1 200px', fontWeight: 600 }} value={esc.nombre} onChange={(e) => onCambio({ ...esc, nombre: e.target.value })} aria-label="Nombre del escenario" />
          <button className="btn chico" onClick={() => onCambio({ ...esc, base: clonar(est.progreso) })} title="Reemplaza el punto de partida por tu estado real de hoy">Partir de mi estado actual</button>
          <button className="btn chico" onClick={() => onCambio({ ...esc, pasos: [{ id: crypto.randomUUID(), cuatri: proximoCuatri(), cursar: [], finales: [] }] })}>Resetear</button>
          <button className="btn chico" onClick={onDuplicar}><Icono n="copiar" />Duplicar</button>
          <button className="btn chico" onClick={onBorrar}><Icono n="borrar" />Borrar</button>
        </div>
      </div>

      <div className="tiles">
        <div className="tile"><div className="lbl">Avance</div><div className="val">{Math.round(despues.porcentaje * 100)}<small>%</small></div><div className="nota">hoy {Math.round(antes.porcentaje * 100)}% · {despues.aprobadas}/{despues.total} materias</div></div>
        <div className="tile"><div className="lbl">Promedio proyectado</div><div className="val">{fmtNota(pd.sinAplazos)}</div><div className="nota">hoy {fmtNota(pa.sinAplazos)} · con aplazos {fmtNota(pd.conAplazos)}</div></div>
        <div className="tile"><div className="lbl">Se habilitan</div><div className="val">{nuevas.length}</div><div className="nota">{nuevas.slice(0, 4).map((x) => motor.materia(x.id).abrev).join(', ') || '—'}</div></div>
      </div>

      <div className="pasos">
        {esc.pasos.map((paso, i) => {
          const v = validaciones[i];
          const base = estadoAntesDe(i);
          const enCurso = new Set(paso.cursar.map((x) => x.materiaId));
          const opciones = motor.plan.materias.filter((m) => !enCurso.has(m.id) && motor.aplica(base, m) && !['aprobada', 'regular'].includes(motor.estadoEfectivo(base, m.id)) && m.tipo !== 'tesis');
          const regulares = motor.plan.materias.filter((m) => motor.estadoEfectivo(base, m.id) === 'regular' || paso.cursar.some((x) => x.materiaId === m.id && x.resultado === 'regular'));
          const clases: ClaseUbicada[] = paso.cursar.flatMap((it) => {
            const cat = it.comision ? catedraPorId(est.horarios.instalados, it.comision.catedraId) : undefined;
            return cat ? clasesDeComision(cat, it.comision!.comision).map((k) => ({ ...k, materiaId: it.materiaId, catedraId: cat.id, etiqueta: motor.materia(it.materiaId).abrev })) : [];
          });
          const choques = detectarChoques(clases);
          return (
            <section key={paso.id} className="paso">
              <div className="fila" style={{ marginBottom: 6 }}>
                <h3 className="espacio" style={{ margin: 0 }}>{etiqueta(paso.cuatri)}</h3>
                {esc.pasos.length > 1 && <button className="btn chico" onClick={() => onCambio({ ...esc, pasos: esc.pasos.filter((_, j) => j !== i) })}>Quitar cuatrimestre</button>}
              </div>
              {v?.excedeTope && <p className="aviso ojo chico"><Icono n="alerta" />Te anotás en {v.excedeTope.usados} contando finales adeudados; el tope es {v.excedeTope.max}.</p>}
              {paso.cursar.map((it, k) => {
                const val = v?.cursar[k];
                const cats = porMateria.get(it.materiaId) ?? [];
                const upd = (c: Partial<typeof it>) => setPaso(i, { ...paso, cursar: paso.cursar.map((x, j) => (j === k ? { ...x, ...c } : x)) });
                return (
                  <div key={it.materiaId} className="paso-item">
                    <div>
                      <button className="btn-texto" style={{ padding: 0, color: 'var(--texto)' }} onClick={() => onAbrir(it.materiaId)}>{motor.materia(it.materiaId).nombre}</button>
                      <div className="chico" style={{ color: val?.ok ? 'var(--ok)' : 'var(--venc)' }}>
                        {val?.ok ? '✓ Cumple correlativas' : val?.motivo ?? `✕ Falta: ${val?.faltan.map((f) => `${f.nombre} (${f.cond === 'final' ? 'final' : motor.estadoEfectivo(base, f.req.id) === 'vencida' ? 'regularidad vencida' : 'regular'})`).join(', ')}`}
                      </div>
                    </div>
                    <select className="entrada" value={it.resultado} onChange={(e) => upd({ resultado: e.target.value as ResultadoCursada })} aria-label="Resultado">
                      <option value="regular">Regularizo</option><option value="promocion">Promociono</option><option value="desaprobada">La pierdo</option>
                    </select>
                    {it.resultado === 'promocion' ? <input className="entrada" type="number" min={7} max={10} style={{ width: 70 }} value={it.nota ?? 7} onChange={(e) => upd({ nota: Number(e.target.value) })} aria-label="Nota" /> : <span />}
                    <select className="entrada" style={{ maxWidth: 170 }} value={it.comision ? `${it.comision.catedraId}|${it.comision.comision ?? ''}` : ''} aria-label="Comisión"
                      onChange={(e) => { const [c, n] = e.target.value.split('|'); upd({ comision: c ? { catedraId: Number(c), comision: n || undefined } : null }); }}>
                      <option value="">{cats.length ? 'Sin comisión' : 'Sin horarios'}</option>
                      {cats.flatMap((c) => comisionesDe(c).map((n) => <option key={c.id + n} value={`${c.id}|${n}`}>Cát. {c.catedra.split('–')[0].trim()} · Com. {n}</option>))}
                    </select>
                    <button className="cerrar" aria-label="Quitar" onClick={() => setPaso(i, { ...paso, cursar: paso.cursar.filter((_, j) => j !== k) })}><Icono n="cerrar" size={18} /></button>
                  </div>
                );
              })}
              {paso.finales.map((f, k) => {
                const val = v?.finales[k];
                return (
                  <div key={'f' + f.materiaId} className="paso-item">
                    <div>
                      <span>Final de {motor.materia(f.materiaId).nombre}</span>
                      <div className="chico" style={{ color: val?.ok ? 'var(--ok)' : 'var(--venc)' }}>{val?.ok ? '✓ Habilitado' : val?.motivo ?? `✕ Falta el final de ${val?.faltan.map((x) => x.nombre).join(', ')}`}</div>
                    </div>
                    <span className="chico tenue">nota</span>
                    <input className="entrada" type="number" min={0} max={10} style={{ width: 70 }} value={f.nota} aria-label="Nota del final"
                      onChange={(e) => setPaso(i, { ...paso, finales: paso.finales.map((x, j) => (j === k ? { ...x, nota: Number(e.target.value) } : x)) })} />
                    <span />
                    <button className="cerrar" aria-label="Quitar" onClick={() => setPaso(i, { ...paso, finales: paso.finales.filter((_, j) => j !== k) })}><Icono n="cerrar" size={18} /></button>
                  </div>
                );
              })}
              <div className="fila" style={{ marginTop: 8 }}>
                <select className="entrada" value="" onChange={(e) => e.target.value && setPaso(i, { ...paso, cursar: [...paso.cursar, { materiaId: e.target.value, resultado: 'regular' }] })} aria-label="Agregar materia para cursar">
                  <option value="">+ Cursar materia…</option>
                  {opciones.map((m) => {
                    const ok = motor.puedeCursar(base, m, { enSimultaneo: new Set([...enCurso, m.id]) });
                    return <option key={m.id} value={m.id}>{ok ? '✓ ' : '✕ '}{m.nombre}</option>;
                  })}
                </select>
                <select className="entrada" value="" onChange={(e) => e.target.value && setPaso(i, { ...paso, finales: [...paso.finales, { materiaId: e.target.value, nota: 7 }] })} aria-label="Agregar final">
                  <option value="">+ Rendir final…</option>
                  {regulares.filter((m) => !paso.finales.some((f) => f.materiaId === m.id)).map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </div>
              {clases.length > 0 && (
                <details style={{ marginTop: 10 }} open={choques.length > 0}>
                  <summary className="chico">{choques.length ? `⚠ ${choques.length} choque(s) de horario` : 'Ver horario de este cuatrimestre'}</summary>
                  <Semana clases={clases} choque={new Set(choques.flatMap((c) => [c.a, c.b]))} />
                </details>
              )}
            </section>
          );
        })}
      </div>
      <button className="btn" style={{ marginTop: 12 }} onClick={() => onCambio({ ...esc, pasos: [...esc.pasos, { id: crypto.randomUUID(), cuatri: siguiente(esc.pasos.at(-1)?.cuatri ?? proximoCuatri()), cursar: [], finales: [] }] })}>
        <Icono n="mas" />Agregar cuatrimestre
      </button>
      {nuevas.length > 0 && (
        <section className="panel" style={{ marginTop: 14 }}>
          <h3>Lo que se destraba con este escenario</h3>
          <div className="chips">{nuevas.map((x) => <button key={x.id + x.para} className="chip" onClick={() => onAbrir(x.id)}>{motor.materia(x.id).abrev} <span className="n">{x.para === 'cursar' ? 'para cursar' : 'para final'}</span></button>)}</div>
        </section>
      )}
    </>
  );
}
