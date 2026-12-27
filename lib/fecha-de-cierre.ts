/** EQC12.1 · Un «Hasta» que ya pasó no se elige: cerraría la tarea para todos. «Cerrar tarea» es otra cosa y va por su lado. */

/** Margen del servidor, por un reloj de la docente unos minutos atrasado. */
export const MARGEN_DE_RELOJ_MS = 5 * 60_000

const alMinuto = (fecha: Date | string) => Math.floor(new Date(fecha).getTime() / 60_000)

/**
 * ¿`nuevo` es un cierre elegido en el pasado? El que la tarea ya tenía puede volver (mandarla de nuevo sin tocar la fecha),
 * comparado al minuto porque el campo de fecha no muestra los segundos. Sin fecha no hay nada que frenar.
 */
export function cierreYaPasado(nuevo: Date | string | null | undefined, guardado: Date | string | null, ahora: Date = new Date(), margen = MARGEN_DE_RELOJ_MS): boolean {
  if (!nuevo) return false
  if (guardado && alMinuto(nuevo) === alMinuto(guardado)) return false
  return new Date(nuevo).getTime() <= ahora.getTime() - margen
}
