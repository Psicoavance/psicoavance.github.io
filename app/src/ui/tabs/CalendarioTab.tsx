import { useMemo, useState } from 'react';
import {
  diasFaltan, hoyLocal, nombreTipo, ordenar, PROPIA, semaforo, textoFaltan, TIPOS, visibles,
  type Evento, type TipoEvento,
} from '../../agenda/agenda';
import {
  borrarEvento, codigoDeGrupo, crearGrupo, guardarEvento, hayServidorAgenda, motor, salirDeGrupo, setAgenda, sincronizarAgenda, unirseConCodigo, useEstado,
} from '../../state';
import { BotonConfirmar, haceCuanto, Icono } from '../comun';

/** Dirección pública de la app: el link de invitación abre ahí (en la PC o en el celular, aunque no tengan el APK). */
const URL_WEB = 'https://luzzitomas9-svg.github.io/horarios-psico/';

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function tituloEvento(e: Evento): string {
  if (e.titulo) return e.titulo;
  const m = e.materiaId && motor.porId.has(e.materiaId) ? motor.materia(e.materiaId).nombre : '';
  return m ? `${nombreTipo(e.tipo)} · ${m}` : nombreTipo(e.tipo);
}

function fechaLarga(f: string, hora?: string) {
  const [y, m, d] = f.split('-').map(Number);
  const dia = new Date(y, m - 1, d).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
  return hora ? `${dia} · ${hora} h` : dia;
}

export function Burbuja({ e, onClick, nombreAgenda }: { e: Evento; onClick?: () => void; nombreAgenda?: string }) {
  const d = diasFaltan(e.fecha);
  const s = semaforo(d);
  return (
    <button className={`burbuja s-${s}`} onClick={onClick}>
      <span className="dias" aria-hidden="true">{d < 0 ? '✓' : d === 0 ? 'HOY' : d}</span>
      <span className="cuerpo">
        <b>{tituloEvento(e)}</b>
        <span>{textoFaltan(d)} · {fechaLarga(e.fecha, e.hora)}</span>
        {nombreAgenda && <span className="ag"><Icono n="grupo" size={13} />{nombreAgenda}</span>}
      </span>
    </button>
  );
}

export function CalendarioTab() {
  const est = useEstado();
  const a = est.agenda;
  const [filtro, setFiltro] = useState<string>('todo');
  const [editando, setEditando] = useState<{ id?: string; fecha?: string } | null>(null);
  const [grupos, setGrupos] = useState(false);
  const hoy = hoyLocal();
  const [mes, setMes] = useState(() => hoy.slice(0, 7));
  const [diaSel, setDiaSel] = useState<string | null>(null);

  const nombreAgenda = (id: string) => (id === PROPIA ? 'Mi agenda' : a.grupos.find((g) => g.id === id)?.nombre ?? 'Grupo');
  const todos = useMemo(() => ordenar(visibles(a).filter((e) => filtro === 'todo' || e.agenda === filtro)), [a, filtro]);
  const futuros = todos.filter((e) => e.fecha >= hoy);
  const pasados = todos.filter((e) => e.fecha < hoy).reverse();
  const delDia = diaSel ? todos.filter((e) => e.fecha === diaSel) : null;
  const etiquetaAg = (e: Evento) => (a.grupos.length ? nombreAgenda(e.agenda) : undefined);
  const notifOk = typeof Notification !== 'undefined';

  return (
    <div>
      <div className="encabezado">
        <div>
          <h1>Calendario</h1>
          <p>Parciales, finales y entregas. Cada evento muestra cuántos días faltan: verde más de una semana, amarillo esta semana, rojo 3 días o menos.</p>
        </div>
        <div className="fila">
          <button className="btn" onClick={() => setGrupos(true)}><Icono n="grupo" />Agendas compartidas</button>
          <button className="btn primario" onClick={() => setEditando({})}><Icono n="mas" />Nuevo evento</button>
        </div>
      </div>

      <div className="fila" style={{ marginBottom: 12 }}>
        <button className="chip" aria-pressed={filtro === 'todo'} onClick={() => setFiltro('todo')}>Todo</button>
        <button className="chip" aria-pressed={filtro === PROPIA} onClick={() => setFiltro(PROPIA)}>Mi agenda</button>
        {a.grupos.map((g) => <button key={g.id} className="chip" aria-pressed={filtro === g.id} onClick={() => setFiltro(g.id)}><Icono n="grupo" size={14} />{g.nombre}</button>)}
        {!a.grupos.length && <button className="btn-texto chico" onClick={() => setGrupos(true)}>+ Compartir con compañeros</button>}
        {a.grupos.length > 0 && <EstadoSync />}
      </div>

      <section className="panel">
        <h3>Lo que viene</h3>
        {futuros.length ? (
          <div className="burbujas">{futuros.slice(0, 12).map((e) => <Burbuja key={e.id} e={e} nombreAgenda={etiquetaAg(e)} onClick={() => setEditando({ id: e.id })} />)}</div>
        ) : (
          <div className="vacio" style={{ padding: 18 }}>
            No tenés eventos próximos. <button className="btn-texto" onClick={() => setEditando({})}>Agendá tu primer parcial</button>
          </div>
        )}
        {futuros.length > 12 && <p className="chico tenue" style={{ margin: '8px 0 0' }}>Y {futuros.length - 12} más en el calendario.</p>}
      </section>

      <div className="grilla" style={{ marginTop: 14 }}>
        <section className="panel">
          <Mes mes={mes} setMes={setMes} eventos={todos} hoy={hoy} diaSel={diaSel} onDia={(f) => setDiaSel(f === diaSel ? null : f)} />
          {delDia && (
            <div style={{ marginTop: 12 }}>
              <div className="fila"><b className="espacio">{fechaLarga(diaSel!)}</b><button className="btn chico" onClick={() => setEditando({ fecha: diaSel! })}><Icono n="mas" />Agregar este día</button></div>
              {delDia.length ? <div className="burbujas lista" style={{ marginTop: 8 }}>{delDia.map((e) => <Burbuja key={e.id} e={e} nombreAgenda={etiquetaAg(e)} onClick={() => setEditando({ id: e.id })} />)}</div>
                : <p className="chico tenue">Nada agendado.</p>}
            </div>
          )}
        </section>
        <section className="panel">
          <h3>Avisos</h3>
          <p className="chico" style={{ marginTop: 0 }}>La app te avisa en la barra de secciones cuando falta 3 días o menos para un evento.</p>
          {notifOk && (
            <label className="fila chico">
              <input type="checkbox" checked={!!a.avisosDelSistema} onChange={async (ev) => {
                const on = ev.target.checked;
                if (on && Notification.permission !== 'granted') {
                  const r = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
                  if (r !== 'granted') { setAgenda({ avisosDelSistema: false }); return; }
                }
                setAgenda({ avisosDelSistema: on });
              }} />
              También avisarme con una notificación del celular o la compu al abrir la app
            </label>
          )}
          {pasados.length > 0 && (
            <details style={{ marginTop: 12 }}>
              <summary className="chico">Eventos pasados ({pasados.length})</summary>
              <div className="burbujas lista" style={{ marginTop: 8 }}>{pasados.slice(0, 30).map((e) => <Burbuja key={e.id} e={e} nombreAgenda={etiquetaAg(e)} onClick={() => setEditando({ id: e.id })} />)}</div>
            </details>
          )}
        </section>
      </div>

      {editando && <EventoDialog id={editando.id} fecha={editando.fecha} agendaInicial={filtro === 'todo' ? PROPIA : filtro} onCerrar={() => setEditando(null)} />}
      {grupos && <GruposDialog onCerrar={() => setGrupos(false)} />}
    </div>
  );
}

function EstadoSync() {
  const a = useEstado().agenda;
  if (!hayServidorAgenda()) return null;
  const pend = a.pendientes?.length ?? 0;
  return (
    <span className="chico tenue fila" style={{ marginLeft: 'auto', gap: 6 }}>
      {a.errorSync ? <span title={a.errorSync}>{pend ? `${pend} cambios sin subir` : 'Sin conexión'}</span> : <span>Compartidas al día · {haceCuanto(a.ultimaSync ?? null)}</span>}
      <button className="btn chico" onClick={() => void sincronizarAgenda()} aria-label="Sincronizar ahora"><Icono n="refrescar" /></button>
    </span>
  );
}

function Mes({ mes, setMes, eventos, hoy, diaSel, onDia }: { mes: string; setMes: (m: string) => void; eventos: Evento[]; hoy: string; diaSel: string | null; onDia: (f: string) => void }) {
  const [y, m] = mes.split('-').map(Number);
  const primero = new Date(y, m - 1, 1);
  const offset = (primero.getDay() + 6) % 7;
  const dias = new Date(y, m, 0).getDate();
  const mover = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const porDia = new Map<string, Evento[]>();
  for (const e of eventos) if (e.fecha.startsWith(mes)) porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]);
  return (
    <div>
      <div className="fila" style={{ marginBottom: 8 }}>
        <button className="btn chico" onClick={() => mover(-1)} aria-label="Mes anterior"><Icono n="izq" /></button>
        <h3 className="espacio" style={{ margin: 0, textAlign: 'center', textTransform: 'capitalize' }}>{MESES[m - 1]} {y}</h3>
        <button className="btn chico" onClick={() => mover(1)} aria-label="Mes siguiente"><Icono n="der" /></button>
      </div>
      <div className="mes">
        {DIAS_SEMANA.map((d) => <div key={d} className="cab">{d}</div>)}
        {Array.from({ length: offset }, (_, i) => <div key={'v' + i} />)}
        {Array.from({ length: dias }, (_, i) => {
          const f = `${mes}-${String(i + 1).padStart(2, '0')}`;
          const ev = porDia.get(f) ?? [];
          return (
            <button key={f} className={`dia${f === hoy ? ' hoy' : ''}${f === diaSel ? ' sel' : ''}`} onClick={() => onDia(f)} aria-label={`${i + 1}${ev.length ? `, ${ev.length} eventos` : ''}`}>
              <span>{i + 1}</span>
              <span className="puntos">{ev.slice(0, 3).map((e) => <i key={e.id} className={`s-${semaforo(diasFaltan(e.fecha, hoy))}`} />)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EventoDialog({ id, fecha, agendaInicial, onCerrar }: { id?: string; fecha?: string; agendaInicial: string; onCerrar: () => void }) {
  const est = useEstado();
  const previo = id ? est.agenda.eventos.find((e) => e.id === id) : undefined;
  const [tipo, setTipo] = useState<TipoEvento>(previo?.tipo ?? 'parcial');
  const [materiaId, setMateriaId] = useState(previo?.materiaId ?? '');
  const [f, setF] = useState(previo?.fecha ?? fecha ?? '');
  const [hora, setHora] = useState(previo?.hora ?? '');
  const [titulo, setTitulo] = useState(previo?.titulo ?? '');
  const [nota, setNota] = useState(previo?.nota ?? '');
  const [agenda, setAg] = useState(previo?.agenda ?? agendaInicial);

  const regs = est.progreso.materias;
  const cursando = motor.plan.materias.filter((m) => regs[m.id]?.estado === 'cursando');
  const regulares = motor.plan.materias.filter((m) => regs[m.id]?.estado === 'regular');
  const usadas = new Set([...cursando, ...regulares].map((m) => m.id));
  const otras = motor.plan.materias.filter((m) => !usadas.has(m.id) && m.tipo !== 'requisito' && m.ciclo !== 'CBC' && regs[m.id]?.estado !== 'aprobada')
    .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(f);
  const guardar = () => { guardarEvento({ agenda, tipo, materiaId, fecha: f, hora, titulo: titulo.trim(), nota: nota.trim() }, id); onCerrar(); };

  return (
    <div className="dialogo" onClick={onCerrar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={previo ? 'Editar evento' : 'Nuevo evento'}>
        <div className="fila"><h2 className="espacio">{previo ? 'Editar evento' : 'Nuevo evento'}</h2><button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Icono n="cerrar" size={22} /></button></div>
        <div className="fila" style={{ marginTop: 12 }}>
          {TIPOS.map(([k, l]) => <button key={k} className="chip" aria-pressed={tipo === k} onClick={() => setTipo(k)}>{l}</button>)}
        </div>
        <div className="form-evento">
          <label className="campo">Materia
            <select value={materiaId} onChange={(e) => setMateriaId(e.target.value)} autoFocus={!previo}>
              <option value="">Sin materia</option>
              {cursando.length > 0 && <optgroup label="Cursando">{cursando.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</optgroup>}
              {regulares.length > 0 && <optgroup label="Regulares (para rendir final)">{regulares.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</optgroup>}
              <optgroup label="Otras materias">{otras.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</optgroup>
            </select>
          </label>
          <div className="fila" style={{ alignItems: 'flex-end' }}>
            <label className="campo" style={{ flex: '1 1 150px' }}>Fecha<input type="date" value={f} onChange={(e) => setF(e.target.value)} /></label>
            <label className="campo" style={{ flex: '1 1 110px' }}>Hora (opcional)<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label>
          </div>
          <label className="campo">Agenda
            <select value={agenda} onChange={(e) => setAg(e.target.value)}>
              <option value={PROPIA}>Mi agenda (solo yo)</option>
              {est.agenda.grupos.map((g) => <option key={g.id} value={g.id}>Compartida: {g.nombre}</option>)}
            </select>
          </label>
          <details open={!!(previo?.titulo || previo?.nota)}>
            <summary className="chico">Más detalles (opcional)</summary>
            <label className="campo" style={{ marginTop: 8 }}>Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder={tituloEvento({ tipo, materiaId, titulo: '' } as Evento)} maxLength={120} /></label>
            <label className="campo" style={{ marginTop: 8 }}>Nota<input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Unidades 1 a 4, aula 12…" maxLength={500} /></label>
          </details>
          {previo?.autor && previo.agenda !== PROPIA && <p className="chico tenue" style={{ margin: 0 }}>Lo agendó {previo.autor}.</p>}
        </div>
        <div className="fila" style={{ marginTop: 14 }}>
          {previo && <BotonConfirmar texto="Borrar" pregunta="¿Borrar?" onOk={() => { borrarEvento(previo.id); onCerrar(); }} />}
          <span className="espacio" />
          <button className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn primario" disabled={!ok} onClick={guardar}>Guardar</button>
        </div>
      </div>
    </div>
  );
}

export function GruposDialog({ onCerrar, codigoInicial }: { onCerrar: () => void; codigoInicial?: string }) {
  const est = useEstado();
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState(codigoInicial ?? '');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const sumarme = (texto: string) => {
    try { setMsg({ ok: true, t: unirseConCodigo(texto).mensaje }); setCodigo(''); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
  };
  const compartir = async (id: string) => {
    const g = est.agenda.grupos.find((x) => x.id === id)!;
    const cod = codigoDeGrupo(id);
    const link = `${URL_WEB}#unirse=${cod.split(':')[1]}`;
    const texto = `Sumate a la agenda “${g.nombre}” en PsicoAvance${link ? `: ${link}` : ''}\nSi no se abre, pegá este código en Calendario › Agendas compartidas:\n${cod}`;
    try {
      if (navigator.share) { await navigator.share({ title: `Agenda ${g.nombre}`, text: texto }); setMsg({ ok: true, t: 'Listo, compartido.' }); return; }
    } catch { /* cancelado o no disponible: se copia */ }
    try { await navigator.clipboard.writeText(texto); setMsg({ ok: true, t: 'Copiado. Pegalo en el grupo de WhatsApp de la materia.' }); }
    catch { setMsg({ ok: false, t: 'No pude copiar. Mantené apretado el código de abajo para copiarlo.' }); setCodigo(cod); }
  };

  return (
    <div className="dialogo" onClick={onCerrar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Agendas compartidas">
        <div className="fila"><h2 className="espacio">Agendas compartidas</h2><button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Icono n="cerrar" size={22} /></button></div>
        <p className="chico tenue">Un grupo es una agenda que comparten con tus compañeros, por ejemplo la de tu comisión. {hayServidorAgenda()
          ? 'Mandá el link una sola vez: después, lo que agregue cualquiera les aparece a todos.'
          : 'Cuando alguien agrega un parcial, lo comparte de nuevo y los demás tocan el link para sumarlo.'} Quien tenga el link puede ver y editar esa agenda.</p>

        {est.agenda.grupos.map((g) => {
          const n = est.agenda.eventos.filter((e) => e.agenda === g.id && !e.borrado).length;
          return (
            <div key={g.id} className="fila grupo-fila">
              <Icono n="grupo" size={18} />
              <span className="espacio"><b>{g.nombre}</b> <span className="chico tenue">· {n} eventos</span></span>
              <button className="btn chico primario" onClick={() => void compartir(g.id)}><Icono n="compartir" />Compartir</button>
              <BotonConfirmar texto="Salir" pregunta="¿Salir y borrar sus eventos?" onOk={() => salirDeGrupo(g.id)} />
            </div>
          );
        })}

        <h3 style={{ marginTop: 16 }}>Crear un grupo</h3>
        <div className="fila">
          <input className="entrada espacio" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Historia · Comisión 3" maxLength={60} />
          <button className="btn primario" disabled={!nombre.trim()} onClick={() => { crearGrupo(nombre); setNombre(''); setMsg({ ok: true, t: 'Grupo creado. Agendá eventos en él y tocá Compartir.' }); }}>Crear</button>
        </div>

        <h3 style={{ marginTop: 16 }}>Sumarme o actualizar con un código</h3>
        <textarea className="entrada" rows={3} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Pegá acá el mensaje, link o código que te pasaron" style={{ width: '100%' }} />
        <div className="fila" style={{ marginTop: 8 }}>
          <span className="espacio" />
          <button className="btn primario" disabled={!codigo.trim()} onClick={() => sumarme(codigo)}>Sumarme</button>
        </div>
        {msg && <p className={`aviso ${msg.ok ? 'info' : 'mal'} chico`} style={{ marginTop: 10 }}>{msg.t}</p>}
      </div>
    </div>
  );
}
