// Cliente mínimo de la agenda compartida: dos llamadas RPC a Supabase por REST (sin SDK).
import type { Evento } from './agenda';

export interface Servidor { url: string; clave: string }

async function rpc<T>(s: Servidor, fn: string, body: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${s.url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      // Las claves nuevas (sb_publishable_…) van solo en "apikey"; las viejas (JWT) también como Bearer.
      headers: { apikey: s.clave, ...(s.clave.startsWith('eyJ') ? { Authorization: `Bearer ${s.clave}` } : {}), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Sin conexión con la agenda compartida. Tus cambios se suben cuando vuelva.');
  }
  if (!r.ok) throw new Error(`La agenda compartida respondió ${r.status}. ${(await r.text().catch(() => '')).slice(0, 120)}`);
  return r.json() as Promise<T>;
}

export const sincronizable = (grupoId: string) => grupoId.length >= 16;

export async function subir(s: Servidor, grupo: string, eventos: Evento[]): Promise<void> {
  for (let i = 0; i < eventos.length; i += 200) {
    await rpc<number>(s, 'agenda_guardar', { p_grupo: grupo, p_eventos: eventos.slice(i, i + 200) });
  }
}

/** Trae lo que cambió desde `desde`. Se pide con 2 minutos de solapamiento: fusionar es idempotente. */
export async function traer(s: Servidor, grupo: string, desde?: string): Promise<{ eventos: Evento[]; ultimo?: string }> {
  const d = desde ? new Date(new Date(desde).getTime() - 120000).toISOString() : null;
  const filas = await rpc<{ datos: Evento; recibido: string }[]>(s, 'agenda_traer', { p_grupo: grupo, p_desde: d });
  const eventos = filas
    .map((f) => f.datos)
    .filter((e) => e && typeof e.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.fecha))
    .map((e) => ({ ...e, agenda: grupo }));
  const ultimo = filas.reduce<string | undefined>((m, f) => (!m || f.recibido > m ? f.recibido : m), desde);
  return { eventos, ultimo };
}
