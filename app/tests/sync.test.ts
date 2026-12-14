import { describe, it, expect, vi, beforeEach } from 'vitest';

// Supabase falso en memoria con la misma lógica que supabase/agenda.sql.
type Fila = { id: string; grupo: string; datos: any; actualizado: string; recibido: string };
let tabla: Fila[] = [];
let reloj = 0;
const ahora = () => new Date(Date.UTC(2026, 11, 14, 12, 0, reloj++)).toISOString();
let caido = false;

function fakeFetch(url: string, init: any) {
  if (caido) return Promise.reject(new TypeError('Failed to fetch'));
  const body = JSON.parse(init.body);
  const fn = url.split('/rpc/')[1];
  if (fn === 'agenda_guardar') {
    for (const e of body.p_eventos) {
      const ya = tabla.find((f) => f.id === e.id);
      if (!ya) tabla.push({ id: e.id, grupo: body.p_grupo, datos: e, actualizado: e.actualizado, recibido: ahora() });
      else if (ya.grupo === body.p_grupo && ya.actualizado < e.actualizado) Object.assign(ya, { datos: e, actualizado: e.actualizado, recibido: ahora() });
    }
    return Promise.resolve(new Response('1'));
  }
  const filas = tabla.filter((f) => f.grupo === body.p_grupo && (!body.p_desde || f.recibido > body.p_desde)).map((f) => ({ datos: f.datos, recibido: f.recibido }));
  return Promise.resolve(new Response(JSON.stringify(filas)));
}

async function dispositivo() {
  vi.resetModules();
  const st = await import('../src/state');
  st.setServidorAgenda({ url: 'https://x.supabase.co', clave: 'k' });
  return st;
}

describe('agenda compartida con servidor', () => {
  beforeEach(() => { tabla = []; caido = false; vi.stubGlobal('fetch', fakeFetch); });

  it('lo que agrega uno le llega al otro, y los borrados también', async () => {
    const A = await dispositivo();
    const g = A.crearGrupo('Historia · Com 1');
    A.guardarEvento({ agenda: g.id, tipo: 'parcial', titulo: '', materiaId: 'hist', fecha: '2026-12-20' });
    await A.sincronizarAgenda();
    expect(tabla).toHaveLength(1);
    const link = A.codigoDeGrupo(g.id);

    const B = await dispositivo();
    B.unirseConCodigo(link);
    await B.sincronizarAgenda();
    const evB = B.getEstado().agenda.eventos.filter((e) => e.agenda === g.id && !e.borrado);
    expect(evB).toHaveLength(1);

    B.guardarEvento({ agenda: g.id, tipo: 'tp', titulo: 'TP 2', fecha: '2026-12-22' });
    B.borrarEvento(evB[0].id);
    await B.sincronizarAgenda();

    // A vuelve a importar el módulo propio: reusamos la instancia vieja guardada en la variable.
    await A.sincronizarAgenda();
    const visiblesA = A.getEstado().agenda.eventos.filter((e) => e.agenda === g.id && !e.borrado);
    expect(visiblesA.map((e) => e.titulo)).toEqual(['TP 2']);
  });

  it('sin conexión queda pendiente y se sube después', async () => {
    const A = await dispositivo();
    const g = A.crearGrupo('Neuro');
    await A.sincronizarAgenda();
    caido = true;
    A.guardarEvento({ agenda: g.id, tipo: 'final', titulo: '', fecha: '2027-02-10' });
    await A.sincronizarAgenda();
    expect(A.getEstado().agenda.errorSync).toMatch(/Sin conexión/);
    expect(A.getEstado().agenda.pendientes).toHaveLength(1);
    caido = false;
    await A.sincronizarAgenda();
    expect(A.getEstado().agenda.pendientes).toHaveLength(0);
    expect(tabla).toHaveLength(1);
  });

  it('los eventos propios nunca se suben', async () => {
    const A = await dispositivo();
    A.crearGrupo('X');
    A.guardarEvento({ agenda: 'propia', tipo: 'otro', titulo: 'Turno médico', fecha: '2026-12-20' });
    await A.sincronizarAgenda();
    expect(tabla).toHaveLength(0);
  });
});

describe('sincronización sin grupos', () => {
  it('no se cuelga si se llama varias veces sin grupos (bug de la página que no responde)', async () => {
    tabla = []; caido = false; vi.stubGlobal('fetch', fakeFetch);
    const A = await dispositivo();
    await A.sincronizarAgenda();
    await A.sincronizarAgenda();
    const g = A.crearGrupo('hola');
    A.guardarEvento({ agenda: g.id, tipo: 'parcial', titulo: '', fecha: '2026-12-18' });
    await Promise.all([A.sincronizarAgenda(), A.sincronizarAgenda()]);
    expect(tabla).toHaveLength(1);
  }, 3000);
});
