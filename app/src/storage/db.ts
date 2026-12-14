// Persistencia local: IndexedDB, con localStorage y memoria como respaldo.
const DB = 'app-psico';
const STORE = 'kv';

type Backend = { get<T>(k: string): Promise<T | undefined>; set(k: string, v: unknown): Promise<void>; del(k: string): Promise<void> };

function idb(): Promise<Backend> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('sin IndexedDB'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = (modo: IDBTransactionMode) => db.transaction(STORE, modo).objectStore(STORE);
      const prom = <T>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
      resolve({
        get: (k) => prom(tx('readonly').get(k)),
        set: async (k, v) => { await prom(tx('readwrite').put(v, k)); },
        del: async (k) => { await prom(tx('readwrite').delete(k)); },
      });
    };
  });
}

function local(): Backend {
  const mem = new Map<string, string>();
  let ls: Storage | null = null;
  try { ls = window.localStorage; ls.setItem('__t', '1'); ls.removeItem('__t'); } catch { ls = null; }
  const pre = 'app-psico:';
  return {
    get: async (k) => { const s = ls ? ls.getItem(pre + k) : mem.get(k) ?? null; return s == null ? undefined : JSON.parse(s); },
    set: async (k, v) => { const s = JSON.stringify(v); if (ls) ls.setItem(pre + k, s); else mem.set(k, s); },
    del: async (k) => { if (ls) ls.removeItem(pre + k); else mem.delete(k); },
  };
}

let backend: Promise<Backend> | null = null;
export let tipoAlmacenamiento: 'IndexedDB' | 'localStorage/memoria' = 'IndexedDB';

function b(): Promise<Backend> {
  if (!backend) backend = idb().catch(() => { tipoAlmacenamiento = 'localStorage/memoria'; return local(); });
  return backend;
}

export const almacen = {
  get: async <T>(k: string) => (await b()).get<T>(k),
  set: async (k: string, v: unknown) => (await b()).set(k, v),
  del: async (k: string) => (await b()).del(k),
};

export const CLAVES = {
  progreso: 'progreso',
  escenarios: 'escenarios',
  config: 'config',
  horariosInstalados: 'horarios-instalados',
  horariosPendientes: 'horarios-pendientes',
  agenda: 'agenda',
  cuenta: 'cuenta',
} as const;
