import { diaDeLaSemanaEnAR, diaIsoAR, fechaCortaConCeroAR, sumarDias } from '@/lib/fecha-ar'

/**
 * CE4 · Atajos de fecha para el «Hasta» de «Mandar la tarea». El DÍA se calcula sobre el reloj en hora de Argentina (`lib/fecha-ar`),
 * no sobre el día del navegador ni el del servidor. El valor es el de un `datetime-local` («AAAA-MM-DDTHH:mm», con 23:59 por defecto):
 * queda en la hora LOCAL del navegador, igual que cuando se escribe a mano, y se convierte igual (`aFecha` del diálogo). No hay conversión aparte.
 */
export type ClaveDeAtajo = 'hoy' | 'en3dias' | 'viernes' | 'enUnaSemana'

export const CLAVES_DE_ATAJO: readonly ClaveDeAtajo[] = ['hoy', 'en3dias', 'viernes', 'enUnaSemana']

export const HORA_DE_CIERRE = '23:59'
const VIERNES = 5

export interface AtajoDeFecha {
  clave: ClaveDeAtajo
  /** AAAA-MM-DDT23:59 */
  valor: string
}

/**
 * Cuántos días faltan para «el viernes»: el próximo. Un viernes, «el viernes» es el de la semana que viene (hoy ya tiene su
 * atajo: «Hoy»).
 */
export function diasHastaElViernes(diaDeLaSemana: number): number {
  const falta = (VIERNES - diaDeLaSemana + 7) % 7
  return falta === 0 ? 7 : falta
}

/**
 * EQB19.3 · Dos atajos nunca dicen la misma fecha. Un martes «En 3 días» es el viernes: queda «El viernes», que nombra el día.
 * Un viernes «El viernes» es el de la semana que viene: queda «En una semana», que no se confunde con hoy.
 */
export function atajosDeFecha(ahora: Date, hora: string = HORA_DE_CIERRE): AtajoDeFecha[] {
  const hoy = diaIsoAR(ahora)
  const en = (dias: number) => `${sumarDias(hoy, dias)}T${hora}`
  const alViernes = diasHastaElViernes(diaDeLaSemanaEnAR(ahora))
  const atajos: AtajoDeFecha[] = [
    { clave: 'hoy', valor: en(0) },
    { clave: 'en3dias', valor: en(3) },
    { clave: 'viernes', valor: en(alViernes) },
    { clave: 'enUnaSemana', valor: en(7) },
  ]
  const repetido: ClaveDeAtajo | null = alViernes === 3 ? 'en3dias' : alViernes === 7 ? 'viernes' : null
  return atajos.filter((a) => a.clave !== repetido)
}

/** CE7b · La fecha que dice un atajo, «25/12» (el día argentino de su valor `AAAA-MM-DDTHH:mm`). */
export function fechaDeAtajo(valor: string): string {
  return fechaCortaConCeroAR(`${valor.slice(0, 10)}T12:00:00-03:00`)
}

/**
 * Un `datetime-local` no trae zona horaria: el navegador lo lee como hora local, que es lo que quiso decir el docente al
 * escribir "viernes 23:59".
 */
export function aFecha(valor: string): Date | null {
  if (!valor) return null
  const fecha = new Date(valor)
  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/** Un instante ISO como valor de un `datetime-local` (hora local, la misma que lee `aFecha`). */
export function aValorLocal(iso: string | null): string {
  const fecha = iso ? new Date(iso) : null
  if (!fecha || Number.isNaN(fecha.getTime())) return ''
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`
}
