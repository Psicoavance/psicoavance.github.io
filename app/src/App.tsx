import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { tipoAlmacenamiento } from './storage/db';
import {
  cargarAlumnoEjemplo, exportarJSON, getEstado, ingresarConLinkDelCorreo, sincronizarAgenda, sincronizarNube, importarJSON, iniciar, motor, reemplazarProgreso, setAgenda, setPerfil, useEstado,
} from './state';
import { BotonConfirmar, descargar, Icono, UICtx, type Solapa } from './ui/comun';
import { ImportarDialog } from './ui/components/ImportarDialog';
import { CuentaPanel, PantallaIngreso, requiereIngreso } from './ui/components/Cuenta';
import { MateriaDetalle } from './ui/components/MateriaDetalle';
import { AvanceTab } from './ui/tabs/AvanceTab';
import { CarreraTab } from './ui/tabs/CarreraTab';
import { HorariosTab } from './ui/tabs/HorariosTab';
import { CalendarioTab, GruposDialog, tituloEvento } from './ui/tabs/CalendarioTab';
import { diasFaltan, hoyLocal, proximos, textoFaltan } from './agenda/agenda';
import { MapaTab } from './ui/tabs/MapaTab';
import { MateriasTab } from './ui/tabs/MateriasTab';
import { SimuladorTab } from './ui/tabs/SimuladorTab';
import './ui/app.css';

const SOLAPAS: [Solapa, string, string][] = [
  ['avance', 'Mi Avance', 'Avance'],
  ['mapa', 'Mapa de Correlatividades', 'Mapa'],
  ['materias', 'Materias', 'Materias'],
  ['horarios', 'Horarios', 'Horarios'],
  ['calendario', 'Calendario', 'Agenda'],
  ['simulador', 'Simulador de Carrera', 'Simular'],
  ['carrera', 'Mapa de Carrera', 'Carrera'],
];

export default function App() {
  const est = useEstado();
  const [unirse, setUnirse] = useState<string | null>(() => (location.hash.startsWith('#unirse=') ? location.hash.slice(1) : null));
  // Link de ingreso del correo (#access_token=… o #error=…): se procesa después de cargar los datos.
  const [linkIngreso] = useState(() => (/access_token=|error_description=/.test(location.hash) ? location.href : null));
  const [avisoIngreso, setAvisoIngreso] = useState<string | null>(null);
  const [ingresando, setIngresando] = useState(!!linkIngreso);
  const [solapa, setSolapa] = useState<Solapa>(() => (unirse ? 'calendario' : linkIngreso ? 'avance' : (location.hash.slice(1) as Solapa) || 'avance'));
  const [materia, setMateria] = useState<string | null>(null);
  const [datos, setDatos] = useState(false);
  const [importar, setImportar] = useState(false);
  const abrirImportar = useCallback(() => { setDatos(false); setImportar(true); }, []);

  useEffect(() => {
    void iniciar().then(async () => {
      avisarDelSistema(); void sincronizarAgenda();
      if (linkIngreso) { setAvisoIngreso(await ingresarConLinkDelCorreo(linkIngreso)); setIngresando(false); }
      else void sincronizarNube();
    });
    // En la app de celular, el link del correo abre psicoavance://ingreso#access_token=…
    if (!Capacitor.isNativePlatform()) return;
    let quitar: (() => void) | undefined;
    void import('@capacitor/app').then(async ({ App: Nativa }) => {
      const h = await Nativa.addListener('appUrlOpen', async ({ url }) => {
        void import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => {});
        setIngresando(true);
        const m = await ingresarConLinkDelCorreo(url); setIngresando(false); if (m) setAvisoIngreso(m);
      });
      quitar = () => void h.remove();
      const inicio = await Nativa.getLaunchUrl();
      if (inicio?.url) { const m = await ingresarConLinkDelCorreo(inicio.url); if (m) setAvisoIngreso(m); }
    });
    return () => quitar?.();
  }, [linkIngreso]);
  useEffect(() => {
    // Agenda compartida: al volver a la app y cada minuto mientras está abierta.
    const alVolver = () => { if (document.visibilityState === 'visible') { void sincronizarAgenda(); void sincronizarNube(); } };
    document.addEventListener('visibilitychange', alVolver);
    const t = setInterval(alVolver, 60000);
    return () => { document.removeEventListener('visibilitychange', alVolver); clearInterval(t); };
  }, []);
  useEffect(() => { history.replaceState(null, '', '#' + solapa); window.scrollTo(0, 0); }, [solapa]);

  const abrirMateria = useCallback((id: string) => setMateria(id), []);
  const irA = useCallback((s: Solapa) => { setMateria(null); setSolapa(s); }, []);
  const aviso = !!est.horarios.pendiente;
  const urgentes = proximos(est.agenda, hoyLocal(), 3).length;
  const badge = (s: Solapa) => (s === 'horarios' && aviso ? '1' : s === 'calendario' && urgentes ? String(urgentes) : null);

  if (est.listo && requiereIngreso() && !est.cuenta.usuario) return <PantallaIngreso ingresando={ingresando} />;

  return (
    <UICtx.Provider value={{ abrirMateria, irA, abrirImportar }}>
      <div className="app">
        <aside className="lateral">
          <div className="marca">
            <div className="logo">Psico<b>Avance</b></div>
            <div className="sub">Lic. en Psicología · UBA<br />Plan de Estudios 1985</div>
          </div>
          <nav className="nav" aria-label="Secciones">
            {SOLAPAS.map(([s, l]) => (
              <button key={s} aria-current={solapa === s ? 'page' : undefined} onClick={() => irA(s)}>
                <Icono n={s} />{l}{badge(s) && <span className="estado e-vencida" style={{ marginLeft: 'auto', padding: '0 6px' }} aria-label={s === 'calendario' ? `${badge(s)} eventos en 3 días o menos` : 'Hay horarios nuevos'}>{badge(s)}</span>}
              </button>
            ))}
          </nav>
          <div className="pie">
            <button onClick={() => setDatos(true)}><Icono n="ajustes" size={18} />{est.cuenta.usuario ? `Mis datos · ${est.cuenta.email}` : 'Ingresar · Mis datos'}</button>
          </div>
        </aside>
        <header className="barra-movil">
          <div className="logo">Psico<b>Avance</b></div>
          <button onClick={() => setDatos(true)} aria-label="Mis datos" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{!est.cuenta.usuario && <span style={{ fontSize: '.85rem', fontWeight: 600 }}>Ingresar</span>}<Icono n="ajustes" size={20} /></button>
        </header>
        <main className="principal">
          {avisoIngreso && <div className="aviso info" style={{ marginBottom: 14 }}><Icono n="info" /><span className="espacio">{avisoIngreso}</span><button className="btn chico" onClick={() => setAvisoIngreso(null)}>OK</button></div>}
          {!est.listo ? <div className="vacio">Cargando…</div> : (
            <>
              {solapa === 'mapa' && <MapaTab />}
              {solapa === 'materias' && <MateriasTab />}
              {solapa === 'horarios' && <HorariosTab />}
              {solapa === 'calendario' && <CalendarioTab />}
              {solapa === 'avance' && <AvanceTab />}
              {solapa === 'simulador' && <SimuladorTab />}
              {solapa === 'carrera' && <CarreraTab />}
            </>
          )}
        </main>
        <nav className="nav-movil" aria-label="Secciones">
          {SOLAPAS.map(([s, , c]) => (
            <button key={s} aria-current={solapa === s ? 'page' : undefined} onClick={() => irA(s)} style={{ position: 'relative' }}>
              <Icono n={s} />{c}
              {badge(s) && <span style={{ position: 'absolute', top: 6, right: '28%', width: 8, height: 8, borderRadius: 4, background: s === 'calendario' ? 'var(--venc)' : 'var(--marca)' }} />}
            </button>
          ))}
        </nav>
      </div>
      {materia && <MateriaDetalle id={materia} onCerrar={() => setMateria(null)} />}
      {datos && <MisDatos onCerrar={() => setDatos(false)} onImportar={abrirImportar} />}
      {importar && <ImportarDialog onCerrar={() => setImportar(false)} />}
      {unirse && est.listo && <GruposDialog codigoInicial={unirse} onCerrar={() => setUnirse(null)} />}
    </UICtx.Provider>
  );
}

/** Al abrir la app, una notificación del sistema por día con lo que vence en 3 días o menos (si el alumno la activó). */
function avisarDelSistema() {
  const a = getEstado().agenda;
  const hoy = hoyLocal();
  if (!a.avisosDelSistema || a.ultimoAvisoSistema === hoy || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const ev = proximos(a, hoy, 3);
  if (!ev.length) return;
  try {
    new Notification(ev.length === 1 ? tituloEvento(ev[0]) : `${ev.length} eventos en los próximos días`, {
      body: ev.slice(0, 4).map((e) => `${textoFaltan(diasFaltan(e.fecha, hoy))}: ${tituloEvento(e)}`).join('\n'), icon: './favicon.svg',
    });
    setAgenda({ ultimoAvisoSistema: hoy });
  } catch { /* algunos navegadores solo permiten notificar desde el service worker */ }
}

function MisDatos({ onCerrar, onImportar }: { onCerrar: () => void; onImportar: () => void }) {
  const est = useEstado();
  const perfil = est.progreso.perfil;
  const archivo = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const importar = async (f: File) => {
    try { setMsg(importarJSON(await f.text())); } catch (e) { setMsg('No se pudo importar: ' + (e as Error).message); }
  };
  return (
    <div className="dialogo" onClick={onCerrar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Mis datos">
        <div className="fila"><h2 className="espacio">Mis datos</h2><button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Icono n="cerrar" size={22} /></button></div>
        <div className="grilla" style={{ marginTop: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          <label className="campo">Nombre<input value={perfil.nombre ?? ''} onChange={(e) => setPerfil({ nombre: e.target.value })} /></label>
          <label className="campo">Año de ingreso al CBC<input type="number" value={perfil.anioIngresoCBC} onChange={(e) => setPerfil({ anioIngresoCBC: Number(e.target.value) })} /></label>
          <label className="campo">Año de inicio en la facultad<input type="number" value={perfil.anioInicioCarrera ?? ''} onChange={(e) => setPerfil({ anioInicioCarrera: e.target.value ? Number(e.target.value) : undefined })} /></label>
        </div>
        <label className="fila chico" style={{ marginTop: 10 }}><input type="checkbox" checked={perfil.incluirCBCEnPromedio} onChange={(e) => setPerfil({ incluirCBCEnPromedio: e.target.checked })} />Incluir las notas del CBC en el promedio</label>
        <p className="chico tenue">El año de ingreso define si te corresponden la tesis (desde 2011), el idioma (desde 1997) y la cantidad de electivas (2 + 3 desde 2001; 6 antes).</p>
        <CuentaPanel />
        <h3 style={{ marginTop: 16 }}>Respaldo</h3>
        <p className="chico tenue" style={{ marginTop: 4 }}>Tus datos se guardan solo en este dispositivo ({tipoAlmacenamiento}). Exportalos para pasarlos a otro equipo.</p>
        <div className="fila">
          <button className="btn primario" onClick={() => descargar(`mi-avance-psicologia-${new Date().toISOString().slice(0, 10)}.json`, exportarJSON())}><Icono n="bajar" />Exportar JSON</button>
          <button className="btn" onClick={() => archivo.current?.click()}><Icono n="subir" />Importar respaldo JSON</button>
          <button className="btn" onClick={onImportar}><Icono n="subir" />Importar historia académica</button>
          <input ref={archivo} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && void importar(e.target.files[0])} />
        </div>
        {msg && <p className="aviso info chico" style={{ marginTop: 10 }}>{msg}</p>}
        <h3 style={{ marginTop: 16 }}>Probar</h3>
        <div className="fila" style={{ marginTop: 6 }}>
          <BotonConfirmar texto="Cargar alumno de ejemplo" pregunta="Reemplaza tu progreso. ¿Seguro?" onOk={() => { void cargarAlumnoEjemplo(); setMsg('Cargado el alumno de ejemplo, con algunos eventos en el Calendario.'); }} />
          <BotonConfirmar texto="Borrar progreso" pregunta="¿Borrar todo de este dispositivo?" onOk={() => { reemplazarProgreso({ perfil, materias: {} }); setMsg('Progreso borrado.'); }} />
        </div>
        <h3 style={{ marginTop: 16 }}>Fuentes del plan y las reglas</h3>
        <ul className="chico" style={{ paddingLeft: 18 }}>
          {motor.plan.fuentes.map((f) => <li key={f.url}><a href={f.url} target="_blank" rel="noreferrer">{f.nombre}</a></li>)}
        </ul>
        <p className="chico tenue" style={{ marginBottom: 0 }}>App no oficial, hecha por estudiantes. Verificá siempre con la Facultad. <a href="https://psicoavance.github.io/privacidad.html" target="_blank" rel="noreferrer">Política de privacidad</a></p>
      </div>
    </div>
  );
}
