import { diaIsoAR } from '@/lib/fecha-ar'
import { AUTODIDACTA } from '@/lib/textos'

/**
 * CG1 · «Agendar en mi calendario»: el `.ics` del examen y de un recordatorio diario. Función pura.
 *
 *  - El examen: un evento de día completo, con aviso el día anterior a las 9.
 *  - «Practicar {materia}»: todos los días a las 19:00 de Argentina (22:00Z, sin horario de verano, por eso sin `VTIMEZONE`),
 *    20 minutos, desde mañana hasta el día antes del examen.
 *
 * El archivo lleva solo el nombre de la materia y el link a ella: ni el nombre de la persona, ni temas, ni resultados.
 */

const HORA_DE_PRACTICA_UTC = '220000'
const MINUTOS_DE_PRACTICA = 20
const MS_POR_DIA = 86_400_000

/** «2026-12-25» → «20261225». */
const compacto = (ymd: string) => ymd.replace(/-/g, '')

/** Suma días a un «AAAA-MM-DD» (calendario, sin zonas). */
function sumarDias(ymd: string, dias: number): string {
  const [a, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d) + dias * MS_POR_DIA).toISOString().slice(0, 10)
}

/** RFC 5545 §3.3.11: se escapan `\`, `;`, `,` y los saltos de línea. */
export function escaparTexto(texto: string): string {
  return texto.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')
}

/** RFC 5545 §3.1: líneas de a lo sumo 75 octetos; la continuación empieza con un espacio. No parte un carácter de varios octetos. */
export function plegarLinea(linea: string): string[] {
  const codificador = new TextEncoder()
  const partes: string[] = []
  let actual = ''
  let octetos = 0
  for (const caracter of linea) {
    const largo = codificador.encode(caracter).length
    // La continuación gasta un octeto en el espacio inicial.
    if (octetos + largo > 75) {
      partes.push(actual)
      actual = ' '
      octetos = 1
    }
    actual += caracter
    octetos += largo
  }
  partes.push(actual)
  return partes
}

function sellar(ahora: Date): string {
  return ahora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

const INICIO_DE_SECUENCIA_UTC = Date.UTC(2026, 0, 1)

/**
 * CK2 · `SEQUENCE`: los minutos de `hoy` desde el 1/1/2026 UTC. Crece con cada descarga sin guardar nada, así un calendario
 * toma la copia nueva (misma UID) como una versión más reciente y no como una repetida. Entero ≥ 0.
 */
export function secuenciaDelCalendario(hoy: Date): number {
  return Math.max(0, Math.floor((hoy.getTime() - INICIO_DE_SECUENCIA_UTC) / 60_000))
}

export interface EntradaDelCalendario {
  materiaId: number
  materia: string
  /** «AAAA-MM-DD» (el calendario de Argentina). */
  fechaExamen: string
  /** El origen del sitio, sin barra final: arma el link a la materia y el dominio de los UID. */
  origen: string
  hoy: Date
}

export function armarCalendario({ materiaId, materia, fechaExamen, origen, hoy }: EntradaDelCalendario): string {
  const base = origen.replace(/\/+$/, '')
  const dominio = (() => {
    try {
      return new URL(base).hostname
    } catch {
      return 'maestria'
    }
  })()
  const link = `${base}/autodidacta/${materiaId}`
  const examen = fechaExamen.slice(0, 10)
  const sello = sellar(hoy)
  const secuencia = `SEQUENCE:${secuenciaDelCalendario(hoy)}`
  // Un salto de línea o un carácter de control en el nombre no puede partir el archivo.
  const nombre = materia.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ').trim()

  const lineas: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MaestrIA//Autodidacta//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:autodidacta-${materiaId}-examen@${dominio}`,
    secuencia,
    `DTSTAMP:${sello}`,
    `DTSTART;VALUE=DATE:${compacto(examen)}`,
    `DTEND;VALUE=DATE:${compacto(sumarDias(examen, 1))}`,
    `SUMMARY:${escaparTexto(AUTODIDACTA.calendario.examen(nombre))}`,
    `DESCRIPTION:${escaparTexto(`${AUTODIDACTA.calendario.descripcionExamen} ${link}`)}`,
    `URL:${link}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escaparTexto(AUTODIDACTA.calendario.examen(nombre))}`,
    'TRIGGER:-PT15H',
    'END:VALARM',
    'END:VEVENT',
  ]

  // La práctica: desde mañana hasta el día antes del examen. Con el examen mañana (o antes), solo el examen.
  const primero = sumarDias(diaIsoAR(hoy), 1)
  const ultimo = sumarDias(examen, -1)
  if (primero <= ultimo) {
    // 22:00Z + 20 minutos = 22:20Z (nunca cruza la medianoche).
    const finUtc = `${HORA_DE_PRACTICA_UTC.slice(0, 2)}${String(Number(HORA_DE_PRACTICA_UTC.slice(2, 4)) + MINUTOS_DE_PRACTICA).padStart(2, '0')}00`
    lineas.push(
      'BEGIN:VEVENT',
      `UID:autodidacta-${materiaId}-practica@${dominio}`,
      secuencia,
      `DTSTAMP:${sello}`,
      `DTSTART:${compacto(primero)}T${HORA_DE_PRACTICA_UTC}Z`,
      `DTEND:${compacto(primero)}T${finUtc}Z`,
      `RRULE:FREQ=DAILY;UNTIL=${compacto(ultimo)}T${HORA_DE_PRACTICA_UTC}Z`,
      `SUMMARY:${escaparTexto(AUTODIDACTA.calendario.practica(nombre))}`,
      `DESCRIPTION:${escaparTexto(`${AUTODIDACTA.calendario.descripcionPractica} ${link}`)}`,
      `URL:${link}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escaparTexto(AUTODIDACTA.calendario.practica(nombre))}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lineas.push('END:VCALENDAR')
  return lineas.flatMap(plegarLinea).join('\r\n') + '\r\n'
}
