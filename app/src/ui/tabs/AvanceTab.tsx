import { recomendar } from '../../domain/recomendaciones';
import { motor, useEstado } from '../../state';
import { Barra, Estado, fmtFecha, fmtNota, Icono, useUI } from '../comun';
import { proximos } from '../../agenda/agenda';
import { Burbuja } from './CalendarioTab';

export function AvanceTab() {
  const est = useEstado();
  const { abrirMateria, irA, abrirImportar } = useUI();
  const p = est.progreso;
  const r = motor.resumenAvance(p);
  const prom = motor.promedio(p);
  const recos = recomendar(motor, p);
  const lim = motor.limiteInscripcion(p);
  const est2 = (id: string) => motor.estadoEfectivo(p, id);
  const cfgOblig = motor.plan.materias.filter((m) => m.ciclo === 'CFG' && m.tipo === 'obligatoria');
  const cfpOblig = motor.plan.materias.filter((m) => m.ciclo === 'CFP' && (m.tipo === 'obligatoria' || m.tipo === 'practica'));
  const ap = (ms: typeof cfgOblig) => ms.filter((m) => est2(m.id) === 'aprobada').length;
  const c = r.electivas.cupo;
  const idioma = ['idioma1', 'idioma2'].map((id) => motor.materia(id)).filter((m) => motor.aplica(p, m));
  const tesis = motor.materia('tesis');
  const maxAp = motor.reglas.permanencia.maxAplazos;
  const plazo = p.perfil.anioInicioCarrera ? p.perfil.anioInicioCarrera + motor.reglas.permanencia.plazoMaximoAnios : null;
  const vacio = Object.keys(p.materias).length === 0;
  const seViene = proximos(est.agenda).slice(0, 3);

  const notas = Array.from({ length: 7 }, (_, i) => i + 4).map((n) => ({ n, c: Object.values(p.materias).filter((x) => x.estado === 'aprobada' && x.nota === n).length }));
  const maxN = Math.max(1, ...notas.map((x) => x.c));

  return (
    <div>
      <div className="encabezado">
        <div>
          <h1>Mi Avance{p.perfil.nombre ? ` · ${p.perfil.nombre}` : ''}</h1>
          <p>Cuenta las 28 materias del título: 15 obligatorias del Ciclo General, 7 del Profesional, la Práctica y {c.sinDistincion ? `${c.total} electivas` : `${c.CFG} + ${c.CFP} electivas`}. El CBC, el idioma y la tesis van aparte.</p>
        </div>
      </div>
      {vacio && <div className="aviso info" style={{ marginBottom: 14 }}><Icono n="info" /><span className="espacio">Todavía no cargaste materias. Importá tu historia académica para completarlo solo, marcalas a mano en Materias, o cargá el alumno de ejemplo desde “Mis datos”.</span><button className="btn primario chico" onClick={abrirImportar}>Importar</button></div>}

      {seViene.length > 0 && (
        <section className="panel" style={{ marginBottom: 14 }}>
          <div className="fila" style={{ marginBottom: 8 }}><h3 className="espacio" style={{ margin: 0 }}>Se viene esta semana</h3><button className="btn-texto" onClick={() => irA('calendario')}>Ver calendario</button></div>
          <div className="burbujas">{seViene.map((e) => <Burbuja key={e.id} e={e} onClick={() => irA('calendario')} />)}</div>
        </section>
      )}
      <div className="tiles">
        <div className="tile">
          <div className="lbl">Carrera completada</div>
          <div className="val">{Math.round(r.porcentaje * 100)}<small>%</small></div>
          <Barra v={r.porcentaje} />
        </div>
        <div className="tile">
          <div className="lbl">Materias aprobadas</div>
          <div className="val">{r.aprobadas}<small> / {r.total}</small></div>
          <div className="nota">CBC {r.cbc.aprobadas}/{r.cbc.total}</div>
        </div>
        <div className="tile">
          <div className="lbl">Cursando</div>
          <div className="val">{r.cursando.length}</div>
          <div className="nota">{r.cursando.map((m) => m.abrev).join(', ') || 'ninguna'}</div>
        </div>
        <div className="tile">
          <div className="lbl">Finales pendientes</div>
          <div className="val">{r.regulares.length}</div>
          <div className="nota">{r.vencidas.length ? `${r.vencidas.length} cursada(s) vencida(s)` : 'regulares sin final'}</div>
        </div>
        <div className="tile" title="Promedio de las notas finales de materias aprobadas. 'Con aplazos' suma cada final desaprobado como una nota más.">
          <div className="lbl">Promedio sin aplazos</div>
          <div className="val">{fmtNota(prom.sinAplazos)}</div>
          <div className="nota">Con aplazos: <b>{fmtNota(prom.conAplazos)}</b> · {prom.notas} notas, {prom.aplazos} aplazos</div>
        </div>
      </div>

      <div className="grilla">
        <section className="panel">
          <h3>Qué conviene hacer ahora</h3>
          {!recos.length && <div className="vacio">Nada urgente. Cargá tu estado para recibir recomendaciones.</div>}
          {recos.slice(0, 9).map((x) => (
            <div key={x.id} className="reco">
              <span className={`pri ${x.prioridad}`} aria-label={`prioridad ${x.prioridad}`} />
              <div className="espacio">
                <b>{x.titulo}</b>
                <p>{x.detalle}</p>
                {x.materias[0] && <button className="btn-texto chico" onClick={() => abrirMateria(x.materias[0])}>Abrir {motor.porId.get(x.materias[0])?.abrev}</button>}
              </div>
            </div>
          ))}
          {recos.length > 9 && <p className="chico tenue">y {recos.length - 9} más.</p>}
          <div className="fila" style={{ marginTop: 8 }}>
            <button className="btn chico" onClick={() => irA('simulador')}>Probar en el simulador</button>
            <button className="btn chico" onClick={() => irA('carrera')}>Ver ruta hasta recibirme</button>
          </div>
        </section>

        <div>
          <section className="panel">
            <h3>Por bloque</h3>
            <Bloque t="CBC" a={r.cbc.aprobadas} n={r.cbc.total} />
            <Bloque t="Ciclo General · obligatorias" a={ap(cfgOblig)} n={cfgOblig.length} />
            {c.sinDistincion ? <Bloque t="Electivas" a={r.electivas.contables} n={c.total} /> : <>
              <Bloque t="Ciclo General · electivas" a={Math.min(r.electivas.CFG, c.CFG)} n={c.CFG} />
              <Bloque t="Ciclo Profesional · electivas" a={Math.min(r.electivas.CFP, c.CFP)} n={c.CFP} />
            </>}
            <Bloque t="Ciclo Profesional · obligatorias y Práctica" a={ap(cfpOblig)} n={cfpOblig.length} />
            {idioma.length > 0 && <Bloque t="Requisito Idioma" a={idioma.filter((m) => est2(m.id) === 'aprobada').length} n={idioma.length} />}
            <div className="fila chico" style={{ marginTop: 8 }}>
              <span className="espacio">Tesis de Licenciatura</span>
              <Estado d={motor.disponibilidad(p, tesis.id)} />
            </div>
          </section>

          <section className="panel">
            <h3>Reglas de permanencia</h3>
            <div className="chico">Aplazos: <b className="num">{prom.aplazos}</b> de un máximo de {maxAp} (33%)</div>
            <Barra v={prom.aplazos / maxAp} color={prom.aplazos >= maxAp - 2 ? 'var(--venc)' : undefined} />
            <div className="chico" style={{ marginTop: 10 }}>Tope de inscripción este cuatrimestre: <b>{lim.max}</b> materias, contando {lim.adeudados} final(es) adeudado(s) y {lim.cursando} en curso → te quedan <b>{lim.libres}</b>.</div>
            {plazo && <div className="chico" style={{ marginTop: 10 }}>Plazo máximo para terminar (10 años sin CBC): <b>{plazo}</b>.</div>}
            {r.regulares.map((m) => motor.venceRegularidad(p, m.id) && (
              <div key={m.id} className="chico" style={{ marginTop: 6 }}>Regularidad de {m.abrev} vence el <b>{fmtFecha(motor.venceRegularidad(p, m.id))}</b></div>
            ))}
            <p className="chico tenue" style={{ marginBottom: 0 }}>{motor.reglas.inscripcion.fuente} {motor.reglas.permanencia.fuente}</p>
          </section>

          <section className="panel">
            <h3>Notas</h3>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 110 }}>
              {notas.map((x) => (
                <div key={x.n} style={{ flex: 1, textAlign: 'center' }} title={`${x.c} materia(s) con ${x.n}`}>
                  <div className="chico num">{x.c || ''}</div>
                  <div style={{ height: (x.c / maxN) * 80, background: x.n >= 9 ? 'var(--marca)' : '#d8b3c9', borderRadius: '4px 4px 0 0', minHeight: x.c ? 4 : 0 }} />
                  <div className="chico tenue">{x.n}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Bloque({ t, a, n }: { t: string; a: number; n: number }) {
  return (
    <div style={{ margin: '8px 0' }}>
      <div className="fila chico"><span className="espacio">{t}</span><b className="num">{a}/{n}</b></div>
      <Barra v={n ? a / n : 0} />
    </div>
  );
}
