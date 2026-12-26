/**
 * BD4 · Las fechas que ve la docente, siempre en hora de Argentina. El servidor corre en
 * UTC y el navegador en la zona de quien mira: sin una zona fija, una ficha dibujada en el
 * servidor decía «8/12» y el navegador «7/12» para un intento de las 23:30 (hora AR), y
 * React se quejaba de la diferencia al hidratar.
 */

export const ZONA_AR = 'America/Argentina/Buenos_Aires'

/** «7/12»: día y mes, en hora de Argentina. */
export function fechaCortaAR(fecha: Date | string, zona: string = ZONA_AR): string {
  return new Date(fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: zona })
}

const PARTES = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_AR, year: 'numeric', month: '2-digit', day: '2-digit' })

/** El día calendario (en hora de Argentina) como milisegundos UTC de su medianoche: sirve para restar días. */
export function diaEnAR(fecha: Date): number {
  const [anio, mes, dia] = PARTES.format(fecha).split('-').map(Number)
  return Date.UTC(anio, mes - 1, dia)
}

const COMPLETA = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, day: 'numeric', month: 'numeric', year: 'numeric' })

/** LS350 · LS335 · «7/12/2026»: día, mes y año en hora de Argentina; vacío si la fecha no es válida (para `toLocaleDateString('es-AR')` sin zona, que en el servidor da UTC). */
export function fechaCompletaAR(fecha: Date | string): string {
  const f = new Date(fecha)
  return Number.isNaN(f.getTime()) ? '' : COMPLETA.format(f)
}

/** LS350 · El año calendario de Argentina. */
export function anioEnAR(fecha: Date): number {
  return new Date(diaEnAR(fecha)).getUTCFullYear()
}

/** LS350 · Día de la semana en Argentina (0 = domingo). */
export function diaDeLaSemanaEnAR(fecha: Date): number {
  return new Date(diaEnAR(fecha)).getUTCDay()
}

const FECHA_HORA = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** BE6 · «7 dic · 14:18»: fecha corta y hora de 24 h, en hora de Argentina. */
export function fechaHoraCortaAR(fecha: Date | string): string {
  const fecha_ = new Date(fecha)
  if (Number.isNaN(fecha_.getTime())) return ''
  const p = Object.fromEntries(FECHA_HORA.formatToParts(fecha_).map((x) => [x.type, x.value]))
  return `${p.day} ${String(p.month).replace('.', '')} · ${p.hour}:${p.minute}`
}

/** LS335 · «8 de diciembre de 2026», desde un día AAAA-MM-DD (se toma el mediodía para que ninguna zona cambie el día). */
export function fechaDeDiaAR(ymd: string): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA_AR })
}

/** LS335 · «8 de diciembre», desde un día AAAA-MM-DD. */
export function fechaLargaDeDiaAR(ymd: string): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: ZONA_AR })
}

// LS441 · Todo lo que muestra una fecha o una hora pasa por este módulo (lo exige `tests/fechas-en-un-solo-lugar.test.ts`):
// con `es-AR` y la zona de Argentina fijas, el servidor (UTC) y el navegador dicen lo mismo y no hay desajuste al hidratar.

const CON_CERO = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, day: '2-digit', month: '2-digit' })

/** «07/12»: día y mes con dos cifras, en hora de Argentina; vacío si la fecha no es válida. */
export function fechaCortaConCeroAR(fecha: Date | string): string {
  const f = new Date(fecha)
  if (Number.isNaN(f.getTime())) return ''
  // Por partes y con relleno a mano: el ICU de algunos entornos da «30/9» con '2-digit'.
  const partes = CON_CERO.formatToParts(f)
  const parte = (tipo: string) => (partes.find((p) => p.type === tipo)?.value ?? '').padStart(2, '0')
  return `${parte('day')}/${parte('month')}`
}

const CON_CERO_Y_ANIO = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, day: '2-digit', month: '2-digit', year: 'numeric' })

/** «29/11/2025»: día, mes y año con ceros, en hora de Argentina. */
export function fechaConCeroYAnioAR(fecha: Date | string): string {
  return CON_CERO_Y_ANIO.format(new Date(fecha))
}

const LARGA = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, day: 'numeric', month: 'long' })
const LARGA_CON_ANIO = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, day: 'numeric', month: 'long', year: 'numeric' })

/** «8 de diciembre», en hora de Argentina. */
export function fechaLargaAR(fecha: Date | string): string {
  return LARGA.format(new Date(fecha))
}

/** «8 de diciembre de 2026», en hora de Argentina. */
export function fechaLargaConAnioAR(fecha: Date | string): string {
  return LARGA_CON_ANIO.format(new Date(fecha))
}

const NUMERICA = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23', timeZone: ZONA_AR })

/** «7/12/26, 23:30»: fecha y hora cortas, la hora en 24 h como en el resto de la app (antes «11:30 p. m.»), en hora de Argentina; vacío si no es válida. */
export function fechaYHoraNumAR(fecha: Date | string): string {
  const f = new Date(fecha)
  return Number.isNaN(f.getTime()) ? '' : NUMERICA.format(f)
}

/** «14:32»: la hora en 24 h. Hora de Argentina salvo que se pida otra zona (la que manda el navegador en las etiquetas de tareas). */
export function horaAR(fecha: Date | string, zona: string = ZONA_AR): string {
  return new Date(fecha).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zona })
}

/** AAAA-MM-DD + n días (n puede ser negativo). Calendario puro: sin horas ni zonas (se hace al mediodía UTC). */
export function sumarDias(ymd: string, dias: number): string {
  const f = new Date(`${ymd}T12:00:00Z`)
  f.setUTCDate(f.getUTCDate() + dias)
  return f.toISOString().slice(0, 10)
}

/** «2026-12-07»: el día calendario de Argentina como texto. */
export function diaIsoAR(fecha: Date): string {
  return PARTES.format(fecha)
}

/** «7/12/2026», desde un día AAAA-MM-DD (el mediodía de Argentina: ninguna zona cambia el día). */
export function fechaCompletaDeDiaAR(ymd: string): string {
  return fechaCompletaAR(`${ymd.slice(0, 10)}T12:00:00-03:00`)
}

const SEMANA_CORTA = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, weekday: 'short' })
const SEMANA_LARGA = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA_AR, weekday: 'long' })

/** «jue», desde un día AAAA-MM-DD. */
export function diaDeSemanaCortoDeDiaAR(ymd: string): string {
  return SEMANA_CORTA.format(new Date(`${ymd}T12:00:00-03:00`)).replace(/\.$/, '')
}

/** «jueves», desde un día AAAA-MM-DD. */
export function diaDeSemanaLargoDeDiaAR(ymd: string): string {
  return SEMANA_LARGA.format(new Date(`${ymd}T12:00:00-03:00`))
}
