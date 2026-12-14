import { describe, it, expect, vi, beforeEach } from 'vitest';

// Nube falsa compartida entre "dispositivos" (misma cuenta).
const nube: { r: { datos: any; actualizado: string } | null } = { r: null };
vi.mock('../src/nube/cuenta', () => ({
  hayNube: () => true,
  enviarCodigo: async () => {},
  verificarCodigo: async (e: string) => e,
  usuarioActual: async () => ({ id: 'u1', email: 'tomas@ejemplo.com' }),
  cerrarSesion: async () => {},
  bajarRespaldo: async () => (nube.r ? structuredClone(nube.r) : null),
  subirRespaldo: async (_u: string, datos: any, actualizado: string) => { nube.r = { datos: structuredClone(datos), actualizado }; },
}));

async function dispositivo() {
  vi.resetModules();
  const st = await import('../src/state');
  st.setServidorAgenda(null);
  return st;
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('respaldo en la nube', () => {
  beforeEach(() => { nube.r = null; });

  it('lo cargado en un dispositivo aparece en otro al ingresar, y vuelve', async () => {
    const A = await dispositivo();
    A.setRegistro('hist', { estado: 'aprobada', nota: 9 });
    A.guardarEvento({ agenda: 'propia', tipo: 'final', titulo: '', materiaId: 'hist', fecha: '2027-02-15' });
    await A.ingresarConCodigo('tomas@ejemplo.com', '123456');
    expect(nube.r?.datos.progreso.materias.hist.nota).toBe(9);

    await espera(5);
    const B = await dispositivo();
    await B.ingresarConCodigo('tomas@ejemplo.com', '123456');
    expect(B.getEstado().progreso.materias.hist?.nota).toBe(9);
    expect(B.getEstado().agenda.eventos).toHaveLength(1);

    await espera(5);
    B.setRegistro('soc', { estado: 'aprobada', nota: 7 });
    await B.sincronizarNube();
    await A.sincronizarNube();
    expect(A.getEstado().progreso.materias.soc?.nota).toBe(7);
    expect(A.getEstado().progreso.materias.hist?.nota).toBe(9);
  });

  it('sin sesión no sube nada', async () => {
    const A = await dispositivo();
    A.setRegistro('hist', { estado: 'aprobada', nota: 8 });
    await A.sincronizarNube();
    expect(nube.r).toBeNull();
  });
});
