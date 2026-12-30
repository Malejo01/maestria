import { copiarDeDondeVino } from '@/lib/de-donde-vino'

/**
 * L61-2 (M2) · El botón de /alumnos: el ingreso de alumno con vuelta a /preparar, que es el camino de «Me preparo solo» que ya
 * existe. Pasa por /sign-in (y no directo a Google) porque ahí está el ingreso por email, que es el que anda dentro de la app
 * de Instagram o Facebook. Sin píxel: es `rol=alumno` (C16).
 */
export function linkParaPrepararse(params: URLSearchParams | null | undefined): string {
  const destino = new URLSearchParams({ rol: 'alumno', callbackUrl: '/preparar' })
  copiarDeDondeVino(params, destino)
  return `/sign-in?${destino.toString()}`
}
