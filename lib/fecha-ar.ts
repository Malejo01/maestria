/**
 * BD4 · Las fechas que ve la docente, siempre en hora de Argentina. El servidor corre en
 * UTC y el navegador en la zona de quien mira: sin una zona fija, una ficha dibujada en el
 * servidor decía «8/12» y el navegador «7/12» para un intento de las 23:30 (hora AR), y
 * React se quejaba de la diferencia al hidratar.
 */

export const ZONA_AR = 'America/Argentina/Buenos_Aires'

/** «7/12»: día y mes, en hora de Argentina. */
export function fechaCortaAR(fecha: Date | string): string {
  return new Date(fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: ZONA_AR })
}

const PARTES = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_AR, year: 'numeric', month: '2-digit', day: '2-digit' })

/** El día calendario (en hora de Argentina) como milisegundos UTC de su medianoche: sirve para restar días. */
export function diaEnAR(fecha: Date): number {
  const [anio, mes, dia] = PARTES.format(fecha).split('-').map(Number)
  return Date.UTC(anio, mes - 1, dia)
}
