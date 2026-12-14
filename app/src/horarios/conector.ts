// Conector remoto: baja los horarios de la URL configurada y elige el adaptador según el formato.
import { detectarFormato, parsear } from './adaptadores';
import type { Formato, HorariosData } from './tipos';

export const URL_DEMO = 'demo:horarios';
/** Horarios reales: los publica una vez por día el repo horarios-psico (GitHub Actions). */
export const URL_OFICIAL = 'https://raw.githubusercontent.com/luzzitomas9-svg/horarios-psico/main/docs/horarios.json';

export interface ResultadoDescarga {
  datos: HorariosData;
  formato: Formato;
  url: string;
}

export class ErrorConector extends Error {
  readonly tipo: 'cors' | 'red' | 'http' | 'formato';
  constructor(tipo: ErrorConector['tipo'], msg: string) {
    super(msg);
    this.tipo = tipo;
  }
}

function charsetDe(ct: string, bytes: Uint8Array): string {
  const m = ct.match(/charset=([\w-]+)/i);
  if (m) return m[1];
  const cabeza = new TextDecoder('latin1').decode(bytes.slice(0, 1024));
  return cabeza.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
}

export async function descargarHorarios(url: string, formatoForzado?: Formato | 'auto', demo?: () => Promise<HorariosData>): Promise<ResultadoDescarga> {
  if (url.startsWith('demo:')) {
    if (!demo) throw new ErrorConector('red', 'No hay datos de ejemplo cargados.');
    return { datos: await demo(), formato: 'json', url };
  }
  let resp: Response;
  try {
    resp = await fetch(url, { cache: 'no-store' });
  } catch {
    const otroOrigen = (() => { try { return new URL(url, location.href).origin !== location.origin; } catch { return false; } })();
    throw new ErrorConector(otroOrigen ? 'cors' : 'red', otroOrigen
      ? 'No se pudo leer el servidor. Puede que no haya conexión o que el servidor no permita leerlo desde el navegador (CORS). Se muestran los horarios guardados.'
      : 'No hay conexión con el servidor. Se muestran los horarios guardados.');
  }
  if (!resp.ok) throw new ErrorConector('http', `El servidor respondió ${resp.status}. Se muestran los horarios guardados.`);
  const bytes = new Uint8Array(await resp.arrayBuffer());
  const ct = resp.headers.get('content-type') ?? '';
  let texto: string;
  try { texto = new TextDecoder(charsetDe(ct, bytes)).decode(bytes); } catch { texto = new TextDecoder('windows-1252').decode(bytes); }
  const formato = formatoForzado && formatoForzado !== 'auto' ? formatoForzado : detectarFormato(texto, ct);
  try {
    const datos = parsear(texto, formato);
    datos.fuente = datos.fuente ?? url;
    return { datos, formato, url };
  } catch (e) {
    throw new ErrorConector('formato', `No pude leer los horarios como ${formato.toUpperCase()}: ${(e as Error).message}`);
  }
}

export function versionDe(d: HorariosData): string {
  return String(d.version ?? d.obtenido ?? d.periodo ?? '');
}
