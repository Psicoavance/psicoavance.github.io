import { useState } from 'react';
import { hayNube } from '../../nube/cuenta';
import { ingresarConCodigo, pedirCodigo, salirDeCuenta, sincronizarNube, useEstado } from '../../state';
import { haceCuanto, Icono } from '../comun';

/** Ingreso con código por correo y estado del respaldo en la nube. Todo es opcional: la app funciona sin cuenta. */
export function CuentaPanel() {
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
      <h3 style={{ marginTop: 16 }}>Cuenta (opcional)</h3>
      <p className="chico tenue" style={{ marginTop: 4 }}>Ingresá con tu correo para tener tu avance y tu agenda en el celular y en la compu. Te mandamos un link para entrar, sin contraseña.</p>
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
