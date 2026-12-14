import { useEffect, useMemo, useRef, useState } from 'react';
import type { Disponibilidad, EstadoMateria, Materia } from '../../domain/types';
import { getEstado, motor, setRegistro, useEstado } from '../../state';
import { CICLO_CORTO, ETIQUETA_DISP, Estado, Icono, TIPO, useUI } from '../comun';
import { catedrasPorMateria } from '../horariosUtil';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function MateriasTab() {
  const est = useEstado();
  const { abrirMateria, abrirImportar } = useUI();
  const p = est.progreso;
  const [q, setQ] = useState('');
  const [ciclo, setCiclo] = useState('');
  const [tipo, setTipo] = useState('');
  const [disp, setDisp] = useState('');
  const [area, setArea] = useState('');
  const [turno, setTurno] = useState('');
  const cats = catedrasPorMateria(est.horarios.instalados);

  const lista = useMemo(() => motor.plan.materias.filter((m) => {
    const d = motor.disponibilidad(p, m.id);
    if (q && !norm(m.nombre + ' ' + (m.alias ?? []).join(' ')).includes(norm(q))) return false;
    if (ciclo && m.ciclo !== ciclo) return false;
    if (tipo && m.tipo !== tipo) return false;
    if (disp && d !== disp) return false;
    if (area && m.area !== area) return false;
    if (turno) {
      const cs = cats.get(m.id) ?? [];
      const horas = cs.flatMap((c) => c.clases.map((k) => Number(k.inicio.split(':')[0])));
      const ok = horas.some((h) => (turno === 'mañana' ? h < 13 : turno === 'tarde' ? h >= 13 && h < 18 : h >= 18));
      if (!ok) return false;
    }
    return true;
  }), [p, q, ciclo, tipo, disp, area, turno, cats]);

  const grupos: [string, Materia[]][] = [];
  for (const m of lista) {
    const g = m.tipo === 'electiva' ? `Electivas · ${CICLO_CORTO[m.ciclo]}` : m.ciclo === 'CBC' ? 'Ciclo Básico Común' : motor.plan.ciclos[m.ciclo].nombre;
    let e = grupos.find((x) => x[0] === g);
    if (!e) grupos.push((e = [g, []]));
    e[1].push(m);
  }

  return (
    <div>
      <div className="encabezado">
        <div>
          <h1>Materias</h1>
          <p>Marcá el estado de cada materia (al marcar Aprobada, cargá la nota al lado). Tocá una para ver sus correlativas, qué destraba y sus cátedras y comisiones.</p>
        </div>
        <button className="btn primario" onClick={abrirImportar}><Icono n="subir" />Importar estado académico</button>
      </div>
      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="fila">
          <input className="entrada" style={{ flex: '1 1 220px' }} type="search" placeholder="Buscar materia…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar materia" />
          <select className="entrada" value={ciclo} onChange={(e) => setCiclo(e.target.value)} aria-label="Ciclo">
            <option value="">Todos los ciclos</option>
            <option value="CBC">CBC</option><option value="CFG">Ciclo General</option><option value="CFP">Ciclo Profesional</option>
          </select>
          <select className="entrada" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo">
            <option value="">Todos los tipos</option>
            {Object.entries(TIPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="entrada" value={disp} onChange={(e) => setDisp(e.target.value)} aria-label="Estado">
            <option value="">Todos los estados</option>
            {Object.entries(ETIQUETA_DISP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="entrada" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Área">
            <option value="">Todas las áreas</option>
            {Object.entries(motor.plan.areas).filter(([k]) => k !== 'investigacion').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="entrada" value={turno} onChange={(e) => setTurno(e.target.value)} aria-label="Turno">
            <option value="">Cualquier turno</option>
            <option value="mañana">Con cursada a la mañana</option>
            <option value="tarde">Con cursada a la tarde</option>
            <option value="noche">Con cursada a la noche</option>
          </select>
        </div>
      </div>
      <div className="panel">
        {!lista.length && <div className="vacio">Ninguna materia coincide con los filtros.</div>}
        {grupos.map(([g, ms]) => (
          <div key={g}>
            <div className="grupo-titulo">{g} <span className="num">({ms.length})</span></div>
            <div className="lista">
              {ms.map((m) => <FilaMateria key={m.id} m={m} d={motor.disponibilidad(p, m.id)} estado={p.materias[m.id]?.estado ?? 'no_cursada'} nota={p.materias[m.id]?.nota} ncat={cats.get(m.id)?.length ?? 0} onAbrir={() => abrirMateria(m.id)} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FilaMateria({ m, d, estado, nota, ncat, onAbrir }: { m: Materia; d: Disponibilidad; estado: EstadoMateria; nota?: number | null; ncat: number; onAbrir: () => void }) {
  const notaRef = useRef<HTMLInputElement>(null);
  const recien = useRef(false);
  useEffect(() => {
    if (estado === 'aprobada' && recien.current) { notaRef.current?.focus(); recien.current = false; }
  }, [estado]);
  const cambiar = (v: EstadoMateria) => {
    const r = motor.registro(getEstado().progreso, m.id);
    if (v === 'aprobada') {
      recien.current = true;
      setRegistro(m.id, { estado: v, fechaAprobacion: r.fechaAprobacion ?? new Date().toISOString().slice(0, 10) });
    } else if (v === 'regular') setRegistro(m.id, { estado: v, fechaRegularidad: r.fechaRegularidad ?? new Date().toISOString().slice(0, 10) });
    else setRegistro(m.id, { estado: v });
  };
  const aprobable = m.tipo !== 'requisito' && m.tipo !== 'tesis';
  return (
    <div className="item fila-materia">
      <button className="nombre" onClick={onAbrir} style={{ background: 'none', border: 0, textAlign: 'left', padding: 0 }}>
        <b>{m.nombre}</b>
        <span className="meta">
          {m.anual && <span className="etiqueta marca">Anual</span>}
          {m.tipo !== 'obligatoria' && <span className="etiqueta">{TIPO[m.tipo]}</span>}
          {m.area && <span className="etiqueta">{motor.plan.areas[m.area]}</span>}
          {ncat > 0 && <span>{ncat} cátedra{ncat > 1 ? 's' : ''} con horario</span>}
        </span>
      </button>
      <Estado d={d} />
      {estado === 'aprobada' && aprobable && (
        <label className="nota-rapida">
          <span>Nota</span>
          <input ref={notaRef} type="number" inputMode="numeric" min={4} max={10} step={1} value={nota ?? ''} placeholder="Nota"
            className={nota == null ? 'falta' : ''}
            onChange={(e) => setRegistro(m.id, { nota: e.target.value === '' ? null : Math.max(0, Math.min(10, Math.round(Number(e.target.value)))) })}
            aria-label={`Nota final de ${m.nombre}`} />
        </label>
      )}
      {d !== 'no_aplica' && (
        <select className="entrada" style={{ minHeight: 32, padding: '3px 6px', fontSize: '.82rem', width: 128 }} value={estado} onChange={(e) => cambiar(e.target.value as EstadoMateria)} aria-label={`Estado de ${m.nombre}`}>
          <option value="no_cursada">No cursada</option>
          <option value="cursando">Cursando</option>
          <option value="regular">Regular</option>
          <option value="aprobada">Aprobada</option>
        </select>
      )}
    </div>
  );
}
