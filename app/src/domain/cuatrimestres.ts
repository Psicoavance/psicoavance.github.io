// Etiquetas de cuatrimestre: "2027-1C" / "2027-2C".
export function cuatriActual(hoy = new Date()): string {
  const y = hoy.getFullYear();
  const m = hoy.getMonth() + 1;
  if (m <= 7) return `${y}-1C`;
  return `${y}-2C`;
}

/** Próximo cuatrimestre en el que uno se puede inscribir. */
export function proximoCuatri(hoy = new Date()): string {
  const y = hoy.getFullYear();
  const m = hoy.getMonth() + 1;
  if (m <= 2) return `${y}-1C`;
  if (m <= 7) return `${y}-2C`;
  return `${y + 1}-1C`;
}

export function siguiente(c: string): string {
  const [y, q] = c.split('-');
  return q === '1C' ? `${y}-2C` : `${Number(y) + 1}-1C`;
}

export function esPrimero(c: string): boolean {
  return c.endsWith('1C');
}

export function etiqueta(c: string): string {
  const [y, q] = c.split('-');
  return `${q === '1C' ? '1er' : '2do'} cuat. ${y}`;
}

/** Fecha aproximada de fin de cursada del cuatrimestre (para simular regularidades). */
export function finDeCuatri(c: string): string {
  const [y, q] = c.split('-');
  return q === '1C' ? `${y}-07-15` : `${y}-12-01`;
}

/** Fecha aproximada de inscripción / inicio del cuatrimestre. */
export function inicioDeCuatri(c: string): string {
  const [y, q] = c.split('-');
  return q === '1C' ? `${y}-03-01` : `${y}-08-01`;
}
