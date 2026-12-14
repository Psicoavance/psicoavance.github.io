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
    createClient(url, clave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'implicit', storageKey: 'psicoavance-sesion' } }));
  return cliente;
}

function traducir(e: { message?: string; status?: number } | null): Error {
  const m = e?.message ?? 'Error desconocido';
  if (/rate limit|too many/i.test(m)) return new Error('Se pidieron demasiados códigos. Esperá unos minutos y probá de nuevo.');
  if (/expired|invalid/i.test(m)) return new Error('El link o el código no es válido o ya venció. Pedí uno nuevo desde Mis datos › Cuenta.');
  if (/fetch|network/i.test(m)) return new Error('Sin conexión. Probá de nuevo cuando tengas internet.');
  return new Error(m);
}

/** Adónde vuelve el link del correo: la app instalada (APK) o la versión web. */
export { URL_WEB } from '../sitio';
import { URL_WEB } from '../sitio';
export const URL_APP = 'psicoavance://ingreso';

export async function enviarCodigo(email: string, nativa = false): Promise<void> {
  const sb = await getCliente();
  const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: nativa ? URL_APP : URL_WEB } });
  if (error) throw traducir(error);
}

/** Ingreso con Google: en la web se va a Google y vuelve; en la app se abre en el navegador del sistema (Google no permite el WebView). */
export async function ingresarConGoogle(nativa = false): Promise<void> {
  const sb = await getCliente();
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: nativa ? URL_APP : URL_WEB, skipBrowserRedirect: nativa, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw traducir(error);
  if (nativa && data.url) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url: data.url });
  }
}

/** Lee lo que trae el link del correo (#access_token=…&refresh_token=… o #error=…). */
export function datosDelLink(url: string): { access_token: string; refresh_token: string } | { error: string } | null {
  const i = url.indexOf('#');
  const q = new URLSearchParams(i >= 0 ? url.slice(i + 1) : url.split('?')[1] ?? '');
  if (q.get('access_token') && q.get('refresh_token')) return { access_token: q.get('access_token')!, refresh_token: q.get('refresh_token')! };
  const err = q.get('error_description') || q.get('error');
  if (err) return { error: /expired|invalid/i.test(err) ? 'El link venció o ya se usó. Pedí uno nuevo desde Mis datos › Cuenta.' : err.replace(/\+/g, ' ') };
  return null;
}

export async function ingresarConLink(t: { access_token: string; refresh_token: string }): Promise<string> {
  const sb = await getCliente();
  const { data, error } = await sb.auth.setSession(t);
  if (error || !data.user) throw traducir(error);
  return data.user.email ?? '';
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
