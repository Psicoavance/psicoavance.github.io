import { useMemo, useState } from 'react';
import { comisionesDe, detectarChoques, type ClaseUbicada } from '../../horarios/comisiones';
import { URL_DEMO, URL_OFICIAL } from '../../horarios/conector';
import { DIAS, DIAS_CORTOS, minutos, turno as turnoDe, type Formato } from '../../horarios/tipos';
import {
  actualizarHorarios, cambiarFuente, ahoraNo, descartarNovedades, desplegarAviso, instalarHorarios, motor, useEstado, vincular,
} from '../../state';
import { haceCuanto, Icono, useUI } from '../comun';
import { CatedraCard } from '../components/MateriaDetalle';
import { catedrasPorMateria, clasesElegidas, PALETA } from '../horariosUtil';

export function HorariosTab() {
  const est = useEstado();
  const h = est.horarios;
  const { abrirMateria } = useUI();
  const [verFuente, setVerFuente] = useState(false);
  const [url, setUrl] = useState(est.config.urlHorarios);
  const [formato, setFormato] = useState<Formato | 'auto'>(est.config.formato);
  const [q, setQ] = useState('');
  const [dia, setDia] = useState('');
  const [turno, setTurno] = useState('');
  const [soloSeguidas, setSoloSeguidas] = useState(false);

  const mias = useMemo(() => clasesElegidas(h.instalados, est.progreso, (id) => {
    const e = est.progreso.materias[id]?.estado;
    return e === 'cursando' || e === 'no_cursada' || e === undefined;
  }), [h.instalados, est.progreso]);
  const choques = useMemo(() => detectarChoques(mias), [mias]);
  const enChoque = new Set(choques.flatMap((c) => [c.a, c.b]));

  const porMateria = catedrasPorMateria(h.instalados);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const explorar = (h.instalados?.catedras ?? []).filter((c) => {
    if (soloSeguidas && !est.config.catedrasSeguidas.includes(c.id) && !Object.values(est.progreso.materias).some((r) => r.comision?.catedraId === c.id)) return false;
    if (q && !norm(`${c.materia} ${c.catedra} ${c.clases.map((k) => k.profesor).join(' ')}`).includes(norm(q))) return false;
    if (dia && !c.clases.some((k) => k.dia === dia)) return false;
    if (turno && !c.clases.some((k) => turnoDe(k.inicio) === turno)) return false;
    return true;
  });

  const guardarFuente = () => { cambiarFuente(url.trim() || URL_OFICIAL, formato); void actualizarHorarios(); };

  return (
    <div>
      <div className="encabezado">
        <div>
          <h1>Horarios</h1>
          <p>
            Período <b>{h.instalados?.periodo ?? '—'}</b>
            {h.instalados?.version != null && <> · versión {String(h.instalados.version)}</>}
            {' · '}consultado {haceCuanto(h.ultimaConsulta)}
            {est.config.urlHorarios === URL_DEMO && <> · <span className="etiqueta marca">datos de ejemplo</span></>}
            {est.config.urlHorarios === URL_OFICIAL && <> · <span className="etiqueta">oficiales, se actualizan cada día</span></>}
          </p>
        </div>
        <div className="fila">
          <button className="btn" onClick={() => setVerFuente((v) => !v)} aria-expanded={verFuente}>Fuente</button>
          <button className="btn primario" onClick={() => void actualizarHorarios()} disabled={h.cargando}>
            <Icono n="refrescar" />{h.cargando ? 'Actualizando…' : 'Actualizar horarios'}
          </button>
        </div>
      </div>

      {h.error && <div className="aviso mal" style={{ marginBottom: 14 }}><Icono n="alerta" />{h.error}</div>}

      {h.pendiente && !h.plegado && (
        <section className="aviso-act" aria-live="polite">
          <h3><Icono n="campana" size={20} />Hay una actualización de horarios</h3>
          {h.periodoNuevo ? (
            <p style={{ margin: '8px 0 12px' }}>Salieron los horarios del período <b>{h.pendiente.periodo}</b>. Al instalarlos vas a ver la nueva oferta; revisá tus comisiones.</p>
          ) : (
            <>
              <p className="chico tenue" style={{ margin: '6px 0 0' }}>Cambió algo en lo que seguís:</p>
              <ul>{h.cambiosPendientes.map((c, i) => <li key={i}>{c.mensaje}</li>)}</ul>
            </>
          )}
          <div className="fila">
            <button className="btn primario" onClick={instalarHorarios}>Instalar</button>
            <button className="btn" onClick={ahoraNo}>Ahora no</button>
          </div>
        </section>
      )}
      {h.pendiente && h.plegado && (
        <div className="aviso-plegado"><Icono n="campana" size={18} />Actualización de horarios disponible<span className="espacio" /><button className="btn chico" onClick={desplegarAviso}>Ver</button></div>
      )}
      {!h.pendiente && h.novedades.length > 0 && (
        <div className="aviso info" style={{ marginBottom: 14 }}>
          <Icono n="info" />
          <div className="espacio">
            <b>Instalado.</b> Lo que cambió quedó marcado como “Actualizado”:
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{h.novedades.map((c, i) => <li key={i}>{c.mensaje}</li>)}</ul>
          </div>
          <button className="btn chico" onClick={descartarNovedades}>Listo</button>
        </div>
      )}

      {verFuente && (
        <section className="panel" style={{ marginBottom: 14 }}>
          <h3>Servidor de horarios</h3>
          <div className="fila">
            <label className="campo" style={{ flex: '1 1 320px' }}>URL
              <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/horarios.json" />
            </label>
            <label className="campo">Formato
              <select value={formato} onChange={(e) => setFormato(e.target.value as Formato | 'auto')}>
                <option value="auto">Detectar</option><option value="json">JSON</option><option value="csv">CSV</option><option value="html">HTML (academica.psi.uba.ar)</option>
              </select>
            </label>
            <button className="btn primario" style={{ alignSelf: 'flex-end' }} onClick={guardarFuente}>Guardar y probar</button>
            <button className="btn" style={{ alignSelf: 'flex-end' }} onClick={() => { setUrl(URL_OFICIAL); setFormato('auto'); }}>Usar oficial</button>
            <button className="btn" style={{ alignSelf: 'flex-end' }} onClick={() => { setUrl(URL_DEMO); setFormato('auto'); }}>Usar ejemplo</button>
          </div>
          <ul className="chico tenue" style={{ marginBottom: 0, paddingLeft: 18 }}>
            <li><b>JSON</b>: el archivo que genera <code>scraper.py</code> (<code>{'{version, periodo, catedras: [{id, materia, catedra, clases: [...]}], cambios?}'}</code>) o una lista de filas.</li>
            <li><b>CSV</b>: una fila por clase con columnas <code>materia, catedra, catedra_id, bloque, grupo, dia, inicio, fin, tipo, profesor, vacantes, obligatorios, aula, observaciones</code>. Separador coma, punto y coma o tab.</li>
            <li><b>HTML</b>: la página <code>Ver154_.php?catedra=N</code> o el listado <code>Ope154_.php</code> de la facultad.</li>
            <li>El navegador solo puede leer servidores que permitan CORS. academica.psi.uba.ar no lo permite y su robots.txt pide no rastrear: lo recomendado es que el scraper publique el JSON en un servidor propio y la app lea de ahí. Si el servidor no responde, la app sigue mostrando la última copia guardada.</li>
          </ul>
        </section>
      )}

      <section className="panel">
        <div className="fila" style={{ marginBottom: 8 }}>
          <h3 className="espacio" style={{ margin: 0 }}>Mi semana</h3>
          {choques.length > 0 && <span className="estado e-vencida">{choques.length} choque{choques.length > 1 ? 's' : ''}</span>}
        </div>
        {!mias.length ? (
          <div className="vacio">Todavía no elegiste comisiones. Abrí una materia (o usá la lista de abajo) y tocá “Elegir comisión”.</div>
        ) : (
          <>
            <Semana clases={mias} choque={enChoque} onAbrir={abrirMateria} />
            {choques.map((c, i) => (
              <p key={i} className="aviso mal chico" style={{ margin: '8px 0 0' }}><Icono n="alerta" />{DIAS_CORTOS[c.a.dia]}: {c.a.etiqueta} ({c.a.inicio}–{c.a.fin}) se superpone con {c.b.etiqueta} ({c.b.inicio}–{c.b.fin}).</p>
            ))}
          </>
        )}
      </section>

      <section className="panel">
        <h3>Explorar cátedras y comisiones</h3>
        <div className="fila" style={{ marginBottom: 6 }}>
          <input className="entrada" style={{ flex: '1 1 200px' }} type="search" placeholder="Materia, cátedra o docente…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
          <select className="entrada" value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Día">
            <option value="">Cualquier día</option>{DIAS.map((d) => <option key={d} value={d}>{DIAS_CORTOS[d]}</option>)}
          </select>
          <select className="entrada" value={turno} onChange={(e) => setTurno(e.target.value)} aria-label="Turno">
            <option value="">Cualquier turno</option><option value="mañana">Mañana</option><option value="tarde">Tarde</option><option value="noche">Noche</option>
          </select>
          <label className="fila chico"><input type="checkbox" checked={soloSeguidas} onChange={(e) => setSoloSeguidas(e.target.checked)} />Solo las que sigo</label>
        </div>
        <p className="chico tenue" style={{ margin: 0 }}>{explorar.length} cátedras · {porMateria.size} materias del plan con horario</p>
        <div className="lista" style={{ marginTop: 8 }}>
          {explorar.slice(0, 60).map((c) => {
            const id = vincular(c.materia);
            const nuevo = h.novedades.some((x) => x.catedra_id === c.id);
            const orden: string[] = [...DIAS];
            const dias = [...new Set(c.clases.map((k) => k.dia))].sort((a, b) => orden.indexOf(a) - orden.indexOf(b)).map((d) => DIAS_CORTOS[d] ?? d).join(" ");
            return (
              <details key={c.id} className="item" style={{ display: 'block' }}>
                <summary style={{ cursor: 'pointer', listStyle: 'revert' }}>
                  <b>{id ? motor.materia(id).nombre : c.materia}</b> <span className="tenue chico">· Cát. {c.catedra} · {comisionesDe(c).length} comisiones · {dias}</span>
                  {nuevo && <span className="etiqueta marca" style={{ marginLeft: 6 }}>Actualizado</span>}
                </summary>
                {id ? <><CatedraCard c={c} materiaId={id} nuevo={nuevo} /><button className="btn-texto chico" onClick={() => abrirMateria(id)}>Ver materia</button></>
                  : <p className="chico tenue">No se pudo asociar “{c.materia}” a una materia del plan.</p>}
              </details>
            );
          })}
        </div>
        {explorar.length > 60 && <p className="chico tenue">Mostrando 60 de {explorar.length}. Afiná la búsqueda para ver el resto.</p>}
      </section>
    </div>
  );
}

export function Semana({ clases, choque, onAbrir }: { clases: ClaseUbicada[]; choque?: Set<ClaseUbicada>; onAbrir?: (id: string) => void }) {
  const ini = Math.min(8 * 60, ...clases.map((k) => minutos(k.inicio)));
  const fin = Math.max(20 * 60, ...clases.map((k) => minutos(k.fin)));
  const desde = Math.floor(ini / 60) * 60, hasta = Math.ceil(fin / 60) * 60;
  const px = 0.75;
  const colores = new Map<string, string>();
  for (const k of clases) if (!colores.has(k.materiaId)) colores.set(k.materiaId, PALETA[colores.size % PALETA.length]);
  const horas = [];
  for (let t = desde; t < hasta; t += 60) horas.push(t);
  return (
    <div className="tabla-caja">
      <div className="semana">
        <div />
        {DIAS.map((d) => <div key={d} className="dcab">{DIAS_CORTOS[d]}</div>)}
        <div style={{ position: 'relative', height: (hasta - desde) * px }}>
          {horas.map((t) => <div key={t} className="hcol" style={{ position: 'absolute', top: (t - desde) * px - 6, right: 0 }}>{t / 60}:00</div>)}
        </div>
        {DIAS.map((d) => (
          <div key={d} className="dia" style={{ height: (hasta - desde) * px, backgroundImage: `repeating-linear-gradient(#0000 0 ${60 * px - 1}px, #eee6eb ${60 * px - 1}px ${60 * px}px)` }}>
            {clases.filter((k) => k.dia === d).map((k, i) => (
              <button key={i} className={`bloque ${choque?.has(k) ? 'choque' : ''}`} onClick={() => onAbrir?.(k.materiaId)}
                style={{ top: (minutos(k.inicio) - desde) * px, height: Math.max(22, (minutos(k.fin) - minutos(k.inicio)) * px - 2), background: colores.get(k.materiaId), textAlign: 'left' }}
                title={`${k.etiqueta} · ${k.tipo_bloque} ${k.grupo} · ${k.inicio}–${k.fin}${k.aula ? ' · ' + k.aula : ''}`}>
                <b>{motor.porId.get(k.materiaId)?.abrev ?? k.etiqueta}</b>
                {k.inicio}–{k.fin} · {k.tipo_bloque === 'Comisiones' ? `Com. ${k.grupo}` : k.tipo_bloque === 'Teóricos' ? `Teórico ${k.grupo}` : `Sem. ${k.grupo}`}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
