import { Capacitor } from '@capacitor/core';
import { useState } from 'react';
import { hayNube } from '../../nube/cuenta';
import { entrarConGoogle, ingresarConCodigo, pedirCodigo, salirDeCuenta, sincronizarNube, useEstado } from '../../state';
import { haceCuanto, Icono } from '../comun';

/** Ingreso con código por correo y estado del respaldo en la nube. Todo es opcional: la app funciona sin cuenta. */
export function CuentaPanel({ pantalla = false }: { pantalla?: boolean }) {
  const c = useEstado().cuenta;
  const [email, setEmail] = useState(c.email ?? '');
  const [codigo, setCodigo] = useState('');
  const [paso, setPaso] = useState<'email' | 'codigo'>('email');
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  if (!hayNube()) return null;

  const correr = async (f: () => Promise<void>) => {
    setOcupado(true); setMsg(null);
    try { await f(); } catch (e) { setMsg({ ok: false, t: (e as Error).message }); } finally { setOcupado(false); }
  };
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  if (c.usuario) {
    return (
      <section>
        <h3 style={{ marginTop: 16 }}>Cuenta</h3>
        <p className="chico" style={{ marginTop: 4 }}>Ingresaste como <b>{c.email}</b>. Tu avance, tus escenarios y tu agenda se guardan en la nube y aparecen en cualquier dispositivo donde ingreses.</p>
        <div className="fila">
          <span className="chico tenue espacio">{c.errorNube ? <span style={{ color: 'var(--venc)' }}>{c.errorNube}</span> : `Respaldo al día · ${haceCuanto(c.ultimaNube)}`}</span>
          <button className="btn chico" disabled={ocupado} onClick={() => void correr(sincronizarNube)}><Icono n="refrescar" />Sincronizar</button>
          <button className="btn chico" disabled={ocupado} onClick={() => void correr(salirDeCuenta)}>Cerrar sesión</button>
        </div>
      </section>
    );
  }

  return (
    <section>
      {!pantalla && <h3 style={{ marginTop: 16 }}>Cuenta</h3>}
      {!pantalla && <p className="chico tenue" style={{ marginTop: 4 }}>Ingresá con Google o con tu correo para tener tu avance y tu agenda en el celular y en la compu.</p>}
      <button className="btn btn-google" disabled={ocupado} onClick={() => void correr(entrarConGoogle)}>
        <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.9-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6C6.6 42.6 14.6 48 24 48z"/></svg>
        Continuar con Google
      </button>
      <p className="chico tenue" style={{ margin: '10px 0 6px' }}>o con un link a tu correo:</p>
      {paso === 'email' ? (
        <form className="fila" onSubmit={(e) => { e.preventDefault(); if (emailOk) void correr(async () => { await pedirCodigo(email); setPaso('codigo'); setMsg({ ok: true, t: `Te mandamos un correo a ${email.trim()} (revisá también spam). Abrí el link “Log In” desde este mismo dispositivo y entrás solo.` }); }); }}>
          <input className="entrada espacio" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" style={{ fontSize: 16 }} />
          <button className="btn primario" disabled={!emailOk || ocupado}>{ocupado ? 'Enviando…' : 'Enviarme el link'}</button>
        </form>
      ) : (
        <form className="fila" onSubmit={(e) => { e.preventDefault(); void correr(async () => { await ingresarConCodigo(email, codigo); setMsg({ ok: true, t: '¡Listo! Ya ingresaste.' }); }); }}>
          <input className="entrada" inputMode="numeric" autoComplete="one-time-code" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="¿Te llegó un código?" maxLength={10} style={{ fontSize: 16, width: 190 }} />
          <button className="btn primario" disabled={codigo.replace(/\D/g, '').length < 6 || ocupado}>{ocupado ? 'Verificando…' : 'Ingresar'}</button>
          <button type="button" className="btn-texto chico" onClick={() => { setPaso('email'); setCodigo(''); setMsg(null); }}>Cambiar correo o reenviar</button>
        </form>
      )}
      {msg && <p className={`aviso ${msg.ok ? 'info' : 'mal'} chico`} style={{ marginTop: 8 }}>{msg.t}</p>}
    </section>
  );
}

/** Se exige ingresar antes de usar la app (en la web publicada y en el APK). Después la sesión queda guardada. */
export const requiereIngreso = () =>
  hayNube() && (Capacitor.isNativePlatform() || ['psicoavance.github.io', 'localhost', '127.0.0.1'].includes(location.hostname));

export function PantallaIngreso({ ingresando }: { ingresando: boolean }) {
  const c = useEstado().cuenta;
  return (
    <div className="ingreso">
      <div className="tarjeta-ingreso">
        <div className="logo-ingreso">Psico<b>Avance</b></div>
        <p className="sub-ingreso">Lic. en Psicología · UBA</p>
        <h1>Ingresá para empezar</h1>
        <p className="tenue">Tu avance, tus notas y tu agenda quedan guardados en tu cuenta y los ves en el celular y en la compu. Solo tenés que ingresar una vez en cada dispositivo.</p>
        {ingresando ? <p className="aviso info"><Icono n="refrescar" />Validando tu cuenta…</p> : <CuentaPanel pantalla />}
        {c.errorNube && !ingresando && <p className="aviso mal chico" style={{ marginTop: 10 }}>{c.errorNube}</p>}
        <p className="chico tenue" style={{ marginTop: 18 }}>App no oficial, hecha por estudiantes. <a href="https://psicoavance.github.io/privacidad.html" target="_blank" rel="noreferrer">Política de privacidad</a></p>
      </div>
    </div>
  );
}
