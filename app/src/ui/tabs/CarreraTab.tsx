import { useMemo, useState } from 'react';
import { etiqueta, proximoCuatri } from '../../domain/cuatrimestres';
import { calcularRuta, type ParametrosRuta, type PrioridadRuta } from '../../domain/ruta';
import { nuevoEscenario } from '../../domain/simulador';
import { getEstado, motor, setEscenarios, useEstado } from '../../state';
import { Icono, useUI } from '../comun';

export function CarreraTab() {
  const est = useEstado();
  const { abrirMateria, irA } = useUI();
  const p = est.progreso;
  const [par, setPar] = useState<ParametrosRuta>({ maxPorCuatri: 4, prioridad: 'rapidez', finalesAlDia: true, areaPractica: p.materias.pp?.variante ?? 'clinica', inicio: proximoCuatri() });
  const r = useMemo(() => calcularRuta(motor, p, par), [p, par]);
  const cuellos = new Set(r.cuellos.map((c) => c.id));
  const anios = r.cuatris.length / 2;

  const alSimulador = () => {
    const e = nuevoEscenario(`Ruta ${par.prioridad} (${par.maxPorCuatri} por cuatri)`, p);
    e.pasos = r.cuatris.map((c) => ({
      id: crypto.randomUUID(), cuatri: c.cuatri,
      cursar: c.materias.filter((m) => m.parte !== 2).map((m) => ({ materiaId: m.id, resultado: par.finalesAlDia ? 'promocion' as const : 'regular' as const, nota: 7 })),
      finales: c.finales.map((id) => ({ materiaId: id, nota: 7 })),
    }));
    setEscenarios([...getEstado().escenarios, e]);
    irA('simulador');
  };

  return (
    <div>
      <div className="encabezado">
        <div>
          <h1>Mapa de Carrera</h1>
          <p>Una ruta posible desde tu estado actual hasta recibirte, respetando correlatividades, materias anuales (empiezan en el 1er cuatrimestre) y la carga que elijas.</p>
        </div>
        <button className="btn" onClick={alSimulador}><Icono n="simulador" />Llevar al simulador</button>
      </div>

      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="fila" style={{ gap: 18 }}>
          <label className="campo">Materias por cuatrimestre: <b style={{ color: 'var(--texto)' }}>{par.maxPorCuatri}</b>
            <input type="range" min={1} max={5} value={par.maxPorCuatri} onChange={(e) => setPar({ ...par, maxPorCuatri: Number(e.target.value) })} />
          </label>
          <div className="campo">Prioridad
            <div className="segmentado" role="group">
              {([['rapidez', 'Rapidez'], ['equilibrio', 'Equilibrio'], ['liviana', 'Carga liviana']] as [PrioridadRuta, string][]).map(([v, l]) => (
                <button key={v} aria-pressed={par.prioridad === v} onClick={() => setPar({ ...par, prioridad: v })}>{l}</button>
              ))}
            </div>
          </div>
          <label className="campo">Área de la Práctica
            <select value={par.areaPractica} onChange={(e) => setPar({ ...par, areaPractica: e.target.value })}>
              {motor.materia('pp').variantes!.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </label>
          <label className="fila chico" style={{ alignSelf: 'flex-end' }}>
            <input type="checkbox" checked={par.finalesAlDia} onChange={(e) => setPar({ ...par, finalesAlDia: e.target.checked })} />
            Rindo cada final en la mesa siguiente (o promociono)
          </label>
        </div>
        <p className="chico tenue" style={{ margin: '10px 0 0' }}>
          {par.prioridad === 'rapidez' && 'Rapidez: llena el cupo y prioriza las materias con la cadena de correlativas más larga detrás.'}
          {par.prioridad === 'equilibrio' && 'Equilibrio: mismo cupo, pero nunca más de una materia anual a la vez.'}
          {par.prioridad === 'liviana' && 'Carga liviana: una materia menos por cuatrimestre y una anual a la vez, para cuidar el promedio.'}
          {!par.finalesAlDia && ' Los finales se rinden un cuatrimestre después y ocupan cupo de inscripción (Res. CD 477/01).'}
        </p>
      </section>

      <div className="tiles">
        <div className="tile"><div className="lbl">Te recibirías</div><div className="val" style={{ fontSize: '1.4rem' }}>{r.egreso ? etiqueta(r.egreso) : '—'}</div><div className="nota">{r.cuatris.length} cuatrimestres (~{anios.toLocaleString('es-AR')} años)</div></div>
        <div className="tile"><div className="lbl">Electivas elegidas</div><div className="val">{r.electivasElegidas.length}</div><div className="nota">Marcá “Me interesa” en una electiva para que la ruta la use.</div></div>
      </div>

      {r.sinUbicar.length > 0 && (
        <div className="aviso ojo" style={{ marginBottom: 14 }}><Icono n="alerta" />No pude ubicar: {r.sinUbicar.map((id) => motor.materia(id).abrev).join(', ')}. Revisá el área de la Práctica o las materias vencidas.</div>
      )}

      <section className="panel" style={{ marginBottom: 14 }}>
        <h3>Ruta cuatrimestre a cuatrimestre</h3>
        {!r.cuatris.length ? <div className="vacio">¡No queda nada por cursar!</div> : (
          <div className="linea-tiempo">
            {r.cuatris.map((c) => (
              <div key={c.cuatri} className="cuatri">
                <h4><span>{etiqueta(c.cuatri)}</span><span className="tenue num">{c.carga}</span></h4>
                {c.materias.map((x) => {
                  const m = motor.materia(x.id);
                  return (
                    <button key={x.id} className={`tarjeta ${m.ciclo} ${m.tipo} ${cuellos.has(x.id) ? 'cuello' : ''}`} onClick={() => abrirMateria(x.id)}>
                      {m.abrev}
                      <small>{x.parte ? `Anual · parte ${x.parte}/2` : m.tipo === 'electiva' ? 'Electiva' : m.tipo === 'requisito' ? 'Requisito' : m.ciclo === 'CFP' ? 'Ciclo Profesional' : 'Ciclo General'}{cuellos.has(x.id) ? ' · cuello de botella' : ''}</small>
                    </button>
                  );
                })}
                {c.finales.length > 0 && <div className="chico tenue">Finales: {c.finales.map((id) => motor.materia(id).abrev).join(', ')}</div>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <h3>Cuellos de botella</h3>
        <p className="chico tenue" style={{ marginTop: 0 }}>Materias que te faltan y abren las cadenas de correlativas más largas. Atrasar una de estas atrasa el egreso.</p>
        <div className="lista">
          {r.cuellos.map((c) => (
            <button key={c.id} className="item" onClick={() => abrirMateria(c.id)}>
              <span className="nombre"><b>{motor.materia(c.id).nombre}</b><span className="meta">Cadena de {c.cadena} cuatrimestres · destraba {c.destraba} materias de tu ruta</span></span>
            </button>
          ))}
          {!r.cuellos.length && <div className="vacio">Sin cuellos de botella.</div>}
        </div>
      </section>
    </div>
  );
}
