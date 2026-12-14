import { describe, it, expect } from 'vitest';
import { codificar, decodificar, diasFaltan, fusionar, semaforo, textoFaltan, type Evento } from '../src/agenda/agenda';

const ev = (id: string, fecha: string, act = '2026-12-01T00:00:00Z', extra: Partial<Evento> = {}): Evento =>
  ({ id, agenda: 'g1', tipo: 'parcial', titulo: '', fecha, actualizado: act, ...extra });

describe('agenda', () => {
  it('cuenta días y arma el semáforo', () => {
    expect(diasFaltan('2026-12-17', '2026-12-14')).toBe(3);
    expect(diasFaltan('2027-01-02', '2026-12-30')).toBe(3);
    expect(semaforo(0)).toBe('rojo');
    expect(semaforo(3)).toBe('rojo');
    expect(semaforo(5)).toBe('amarillo');
    expect(semaforo(8)).toBe('verde');
    expect(semaforo(-1)).toBe('pasado');
    expect(textoFaltan(1)).toBe('Mañana');
  });
  it('fusiona por id quedándose con la versión más nueva', () => {
    const r = fusionar([ev('a', '2026-12-20'), ev('b', '2026-12-21')],
      [ev('a', '2026-12-22', '2026-12-05T00:00:00Z'), ev('b', '2026-12-25', '2026-11-01T00:00:00Z'), ev('c', '2026-12-30')]);
    expect(r.nuevos).toBe(1);
    expect(r.cambiados).toBe(1);
    expect(r.eventos.find((e) => e.id === 'a')!.fecha).toBe('2026-12-22');
    expect(r.eventos.find((e) => e.id === 'b')!.fecha).toBe('2026-12-21');
  });
  it('codifica y decodifica un grupo, también dentro de un mensaje', () => {
    const cod = codificar({ id: 'g1', nombre: 'Comisión 3 – Historia', unido: '' }, [ev('a', '2026-12-20', undefined, { titulo: 'Parcial ñandú' }), { ...ev('x', '2026-12-20'), agenda: 'propia' }]);
    const p = decodificar(`Sumate a la agenda: https://app/#unirse=${cod.split(':')[1]} o pegá ${cod}`);
    expect(p.grupo.nombre).toBe('Comisión 3 – Historia');
    expect(p.eventos.map((e) => e.id)).toEqual(['a']);
    expect(p.eventos[0].titulo).toBe('Parcial ñandú');
    expect(() => decodificar('hola')).toThrow();
  });
});
