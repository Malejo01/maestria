import { diaDeLaSemanaEnAR, diaIsoAR, fechaCortaConCeroAR } from '@/lib/fecha-ar'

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

/** AAAA-MM-DD + n días (calendario puro: sin horas, sin zonas). */
function sumarDias(ymd: string, dias: number): string {
  const f = new Date(`${ymd}T12:00:00Z`)
  f.setUTCDate(f.getUTCDate() + dias)
  return f.toISOString().slice(0, 10)
}

/**
 * Cuántos días faltan para «el viernes»: el próximo. Un viernes, «el viernes» es el de la semana que viene (hoy ya tiene su
 * atajo: «Hoy»).
 */
export function diasHastaElViernes(diaDeLaSemana: number): number {
  const falta = (VIERNES - diaDeLaSemana + 7) % 7
  return falta === 0 ? 7 : falta
}

export function atajosDeFecha(ahora: Date, hora: string = HORA_DE_CIERRE): AtajoDeFecha[] {
  const hoy = diaIsoAR(ahora)
  const en = (dias: number) => `${sumarDias(hoy, dias)}T${hora}`
  return [
    { clave: 'hoy', valor: en(0) },
    { clave: 'en3dias', valor: en(3) },
    { clave: 'viernes', valor: en(diasHastaElViernes(diaDeLaSemanaEnAR(ahora))) },
    { clave: 'enUnaSemana', valor: en(7) },
  ]
}

/** CE7b · La fecha que dice un atajo, «25/12» (el día argentino de su valor `AAAA-MM-DDTHH:mm`). */
export function fechaDeAtajo(valor: string): string {
  return fechaCortaConCeroAR(`${valor.slice(0, 10)}T12:00:00-03:00`)
}
