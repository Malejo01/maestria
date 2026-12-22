/**
 * EQB4.2 · El nombre de un archivo que baja el docente (notas, tareas), sin caracteres sueltos.
 * «EQB 2º A» da `eqb-2-a`, no `eqb-2-º-a`: se sacan los indicadores ordinales (º ª °), las tildes y la «ñ».
 * Si no queda nada, va el de respaldo.
 */
export function nombreDeArchivo(texto: string, respaldo = 'archivo'): string {
  const limpio = texto
    .replace(/[ºª°]/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return limpio || respaldo
}
