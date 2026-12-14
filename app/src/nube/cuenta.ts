// Cuenta del alumno (Supabase Auth, ingreso con código por correo) y respaldo en la nube.
// supabase-js se carga recién cuando hace falta, para que la app abra rápido y funcione sin cuenta.
import type { SupabaseClient } from '@supabase/supabase-js';
import { SERVIDOR_AGENDA } from '../agenda/servidor';

let cliente: Promise<SupabaseClient> | null = null;

export const hayNube = () => !!SERVIDOR_AGENDA;

export function getCliente(): Promise<SupabaseClient> {
  if (!SERVIDOR_AGENDA) return Promise.reject(new Error('No hay servidor configurado.'));
  const { url, clave } = SERVIDOR_AGENDA;
  cliente ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, clave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'psicoavance-sesion' } }));
  return cliente;
}

function traducir(e: { message?: string; status?: number } | null): Error {
  const m = e?.message ?? 'Error desconocido';
  if (/rate limit|too many/i.test(m)) return new Error('Se pidieron demasiados códigos. Esperá unos minutos y probá de nuevo.');
  if (/expired|invalid/i.test(m)) return new Error('El código no es válido o venció. Pedí uno nuevo.');
  if (/fetch|network/i.test(m)) return new Error('Sin conexión. Probá de nuevo cuando tengas internet.');
  return new Error(m);
}

export async function enviarCodigo(email: string): Promise<void> {
  const sb = await getCliente();
  const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  if (error) throw traducir(error);
}

export async function verificarCodigo(email: string, codigo: string): Promise<string> {
  const sb = await getCliente();
  const { data, error } = await sb.auth.verifyOtp({ email: email.trim(), token: codigo.replace(/\D/g, ''), type: 'email' });
  if (error || !data.user) throw traducir(error);
  return data.user.email ?? email;
}

export async function usuarioActual(): Promise<{ id: string; email: string } | null> {
  const sb = await getCliente();
  const { data } = await sb.auth.getSession();
  const u = data.session?.user;
  return u ? { id: u.id, email: u.email ?? '' } : null;
}

export async function cerrarSesion(): Promise<void> {
  const sb = await getCliente();
  await sb.auth.signOut({ scope: 'local' });
}

export interface Respaldo { datos: unknown; actualizado: string }

export async function bajarRespaldo(): Promise<Respaldo | null> {
  const sb = await getCliente();
  const { data, error } = await sb.from('respaldos').select('datos, actualizado').maybeSingle();
  if (error) throw traducir(error);
  return data as Respaldo | null;
}

export async function subirRespaldo(usuario: string, datos: unknown, actualizado: string): Promise<void> {
  const sb = await getCliente();
  const { error } = await sb.from('respaldos').upsert({ usuario, datos, actualizado });
  if (error) throw traducir(error);
}
