import { useRef, useState } from 'react';
import { interpretarTexto, type FilaImportada } from '../../domain/importar';
import type { EstadoMateria, RegistroMateria } from '../../domain/types';
import { getEstado, importarJSON, motor, reemplazarProgreso } from '../../state';
import { Icono } from '../comun';

const ESTADOS: [EstadoMateria, string][] = [['aprobada', 'Aprobada'], ['regular', 'Regular'], ['cursando', 'Cursando'], ['no_cursada', 'No cursada']];

async function leerArchivo(f: File): Promise<string> {
  const buf = new Uint8Array(await f.arrayBuffer());
  let t = new TextDecoder('utf-8').decode(buf);
  if (t.includes(String.fromCharCode(0xfffd))) t = new TextDecoder('windows-1252').decode(buf);
  return t;
}

/** HTML guardado de la historia académica → una línea por fila de tabla. */
function textoDeHTML(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const filas = [...doc.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('td,th')].map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()).join('\t'));
  return filas.length ? filas.join('\n') : doc.body?.innerText ?? doc.body?.textContent ?? '';
}

interface FilaEditable extends FilaImportada { usar: boolean }

export function ImportarDialog({ onCerrar }: { onCerrar: () => void }) {
  const [texto, setTexto] = useState('');
  const [filas, setFilas] = useState<FilaEditable[] | null>(null);
  const [sinReconocer, setSinReconocer] = useState<string[]>([]);
  const [modo, setModo] = useState<'combinar' | 'reemplazar'>('combinar');
  const [cbc, setCbc] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const analizar = (t: string) => {
    const r = interpretarTexto(t, motor);
    setFilas(r.filas.map((f) => ({ ...f, usar: true })));
    setSinReconocer(r.sinReconocer);
    setMsg(r.filas.length ? null : 'No reconocí ninguna materia. Probá copiando la tabla completa de tu historia académica (una materia por renglón).');
  };

  const subir = async (f: File) => {
    setMsg(null);
    const nombre = f.name.toLowerCase();
    if (nombre.endsWith('.pdf')) { setMsg('Todavía no leo PDF directamente. Abrilo, seleccioná todo (Ctrl+A), copiá y pegá el texto acá.'); return; }
    const t = await leerArchivo(f);
    if (nombre.endsWith('.json') || t.trimStart().startsWith('{')) {
      try { setMsg(importarJSON(t)); setFilas(null); return; } catch (e) { setMsg((e as Error).message); return; }
    }
    const plano = nombre.endsWith('.html') || nombre.endsWith('.htm') || /^\s*</.test(t) ? textoDeHTML(t) : t;
    setTexto(plano);
    analizar(plano);
  };

  const cbcIds = motor.plan.grupos['@CBC'].ids;
  const prog = getEstado().progreso;
  const faltaCBC = !!filas?.some((f) => f.usar && !f.materiaId?.startsWith('cbc-')) &&
    cbcIds.some((id) => !filas?.some((f) => f.usar && f.materiaId === id) && motor.estadoEfectivo(prog, id) !== 'aprobada');

  const aplicar = () => {
    if (!filas) return;
    const base = getEstado().progreso;
    const materias: Record<string, RegistroMateria> = modo === 'reemplazar' ? {} : { ...base.materias };
    let n = 0;
    for (const f of filas) {
      if (!f.usar || !f.materiaId || !f.estado) continue;
      const prev = materias[f.materiaId] ?? { estado: 'no_cursada' as const };
      const r: RegistroMateria = { ...prev, estado: f.estado };
      if (f.estado === 'aprobada') { r.nota = f.nota ?? prev.nota ?? null; r.fechaAprobacion = f.fecha ?? prev.fechaAprobacion ?? null; }
      if (f.estado === 'regular') r.fechaRegularidad = f.fecha ?? prev.fechaRegularidad ?? new Date().toISOString().slice(0, 10);
      if (f.aplazos.length) r.aplazos = [...new Set([...(prev.aplazos ?? []), ...f.aplazos])];
      materias[f.materiaId] = r;
      n++;
    }
    if (cbc && faltaCBC) for (const id of cbcIds) if (materias[id]?.estado !== 'aprobada') materias[id] = { ...materias[id], estado: 'aprobada' };
    reemplazarProgreso({ ...base, materias });
    setMsg(`Listo: se cargaron ${n} materias${cbc && faltaCBC ? ' y el CBC completo' : ''}. Revisá Mi Avance.`);
    setFilas(null);
    setTexto('');
  };

  const upd = (i: number, c: Partial<FilaEditable>) => setFilas((fs) => fs!.map((f, j) => (j === i ? { ...f, ...c } : f)));
  const usadas = filas?.filter((f) => f.usar).length ?? 0;

  return (
    <div className="dialogo" onClick={onCerrar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Importar estado académico" style={{ width: 'min(820px, 100%)' }}>
        <div className="fila"><h2 className="espacio">Importar estado académico</h2><button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Icono n="cerrar" size={22} /></button></div>
        {!filas && (
          <>
            <p className="chico tenue">Pegá el texto de tu historia académica o certificado analítico (copiá la tabla desde el sistema o desde el PDF), o subí un archivo: la página guardada (.html), una planilla (.csv/.txt con materia, estado, nota y fecha) o un respaldo de esta app (.json). Antes de guardar vas a ver lo que entendí.</p>
            <textarea className="entrada" style={{ width: '100%', minHeight: 180, fontFamily: 'ui-monospace, monospace', fontSize: '.82rem', padding: 10 }} value={texto} onChange={(e) => setTexto(e.target.value)}
              placeholder={'Procesos Psicológicos Básicos   20/07/2022   8 (ocho)   Aprobado\nEstadística   01/03/2022   2 (dos)   Insuficiente\nMetodología de la Investigación   01/03/2025   Regular'} aria-label="Texto de la historia académica" />
            <div className="fila" style={{ marginTop: 10 }}>
              <button className="btn primario" disabled={!texto.trim()} onClick={() => analizar(texto)}>Analizar texto</button>
              <button className="btn" onClick={() => archivo.current?.click()}><Icono n="subir" />Subir archivo</button>
              <input ref={archivo} type="file" hidden accept=".html,.htm,.txt,.csv,.tsv,.json,.pdf,text/*,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = ''; }} />
            </div>
          </>
        )}
        {msg && <p className="aviso info chico" style={{ marginTop: 10 }}><Icono n="info" />{msg}</p>}
        {filas && filas.length > 0 && (
          <>
            <p className="chico" style={{ marginTop: 10 }}>Reconocí <b>{filas.length}</b> materias. Corregí lo que haga falta y destildá lo que no quieras cargar.</p>
            <div className="tabla-caja" style={{ maxHeight: '45vh', overflow: 'auto' }}>
              <table className="tabla">
                <thead><tr><th /><th>Materia</th><th>Estado</th><th>Nota</th><th>Fecha</th><th>Aplazos</th></tr></thead>
                <tbody>
                  {filas.map((f, i) => (
                    <tr key={i} style={{ opacity: f.usar ? 1 : 0.45 }}>
                      <td><input type="checkbox" checked={f.usar} onChange={(e) => upd(i, { usar: e.target.checked })} aria-label="Usar" /></td>
                      <td style={{ minWidth: 190 }}>
                        <select className="entrada" style={{ width: '100%', minHeight: 32, fontSize: '.82rem' }} value={f.materiaId ?? ''} onChange={(e) => upd(i, { materiaId: e.target.value || null })}>
                          {motor.plan.materias.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                        </select>
                        <div className="tenue" style={{ fontSize: '.7rem', marginTop: 2 }} title={f.linea}>{f.linea.slice(0, 70)}{f.linea.length > 70 ? '…' : ''}</div>
                      </td>
                      <td>
                        <select className="entrada" style={{ minHeight: 32, fontSize: '.82rem' }} value={f.estado ?? 'no_cursada'} onChange={(e) => upd(i, { estado: e.target.value as EstadoMateria })}>
                          {ESTADOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </td>
                      <td><input className="entrada" type="number" min={0} max={10} style={{ width: 62, minHeight: 32 }} value={f.nota ?? ''} disabled={f.estado !== 'aprobada'} onChange={(e) => upd(i, { nota: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Nota" /></td>
                      <td><input className="entrada" type="date" style={{ minHeight: 32, fontSize: '.8rem' }} value={f.fecha ?? ''} onChange={(e) => upd(i, { fecha: e.target.value || null })} aria-label="Fecha" /></td>
                      <td className="num">{f.aplazos.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sinReconocer.length > 0 && (
              <details style={{ marginTop: 8 }}>
                <summary className="chico">{sinReconocer.length} renglón(es) sin materia reconocida</summary>
                <ul className="chico tenue" style={{ paddingLeft: 18 }}>{sinReconocer.slice(0, 30).map((l, i) => <li key={i}>{l}</li>)}</ul>
              </details>
            )}
            {faltaCBC && <label className="fila chico" style={{ marginTop: 8 }}><input type="checkbox" checked={cbc} onChange={(e) => setCbc(e.target.checked)} />El texto no trae el CBC: marcarlo como aprobado (es requisito para cursar en la facultad)</label>}
            <div className="fila" style={{ marginTop: 10 }}>
              <div className="segmentado" role="group" aria-label="Modo">
                <button aria-pressed={modo === 'combinar'} onClick={() => setModo('combinar')}>Combinar con lo cargado</button>
                <button aria-pressed={modo === 'reemplazar'} onClick={() => setModo('reemplazar')}>Reemplazar todo</button>
              </div>
              <span className="espacio" />
              <button className="btn" onClick={() => setFilas(null)}>Volver</button>
              <button className="btn primario" disabled={!usadas} onClick={aplicar}>Cargar {usadas} materias</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
