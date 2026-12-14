// Servidor de la agenda compartida (Supabase). La clave es la pública ("publishable"):
// está pensada para ir en la app; la base solo deja usar las funciones de supabase/agenda.sql.
// Si queda en null, las agendas compartidas funcionan solo por link/código.
export const SERVIDOR_AGENDA: { url: string; clave: string } | null = {
  url: 'https://ikyebsgqifmezehgtifr.supabase.co',
  clave: 'sb_publishable_OQYnxX-BdKBG6h_3UaC7TQ_FX7PQpD5',
};
