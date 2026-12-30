/**
 * El mensaje que el docente le manda al alumno cuando la tarea está lista.
 *
 * Es texto para pegar en WhatsApp, así que es puro: sin formato, sin emojis y
 * con el link en su propio renglón para que la app lo vuelva tocable. La
 * regla más importante es NO inventar: no dice "para esta semana" si el
 * docente no puso fecha, ni nombra a un alumno si la tarea va para varios.
 */
import { temaCorto } from '@/lib/alumnos-docente'
import { diaDeLaSemanaEnAR, fechaCortaAR, horaAR } from '@/lib/fecha-ar'
import { COMPARTIR_TAREA } from '@/lib/textos'

export interface DatosDelMensaje {
  /** Nombre del alumno, sólo si la tarea va para una sola persona. */
  nombre: string | null
  /** Los temas de la tarea, tal como están en el temario. */
  temas: string[]
  materia: string
  link: string
  /** Hasta cuándo se puede hacer, si el docente puso fecha. */
  hasta: Date | null
  /** Desde cuándo la ve el alumno; sólo se dice si todavía no llegó. */
  desde?: Date | null
  /** L59 (K9) · El último renglón, si el de siempre («no necesitás cuenta») no vale. */
  pie?: string
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** "el viernes 12/12": día de la semana para ubicarse, fecha para no confundirse. */
export function fechaParaMensaje(fecha: Date): string {
  // LS350: día y día de la semana de Argentina (en el servidor, en UTC, un plazo de las 23:59 pasaba al día siguiente).
  return `el ${DIAS[diaDeLaSemanaEnAR(fecha)]} ${fechaCortaAR(fecha)}`
}

/** De qué es la tarea: el tema como está escrito, entre comillas («El cuento», «Límites» y «Derivadas»), o la materia. */
export function deQueEs(temas: string[], materia: string): string {
  const cortos = [...new Set(temas.map((tema) => temaCorto(tema)).filter(Boolean))]
  if (cortos.length === 1) return `«${cortos[0]}»`
  if (cortos.length === 2) return `«${cortos[0]}» y «${cortos[1]}»`
  // Con tres temas o más la lista no entra en una frase: se nombra la materia.
  return materia
}

export function armarMensaje({ nombre, temas, materia, link, hasta, desde, pie }: DatosDelMensaje, ahora: Date = new Date()): string {
  const primerNombre = nombre?.trim().split(/\s+/)[0]
  const saludo = primerNombre ? `Hola ${primerNombre}` : 'Hola'
  const plazo = hasta ? ` Tenés tiempo hasta ${fechaParaMensaje(hasta)}.` : ''

  const apertura = desde && desde > ahora ? ` ${COMPARTIR_TAREA.seAbre(fechaParaMensaje(desde), horaAR(desde))}` : ''

  return [
    `${saludo}, te dejo una tarea de ${deQueEs(temas, materia)}.${apertura}${plazo}`,
    link,
    pie ?? 'Entrás con tu nombre, no necesitás cuenta.',
  ].join('\n')
}

/** L59 (K9) · La tarea en Mis tareas, sin el código del grupo. La misma ruta que `hrefDeTarea` (lib/avisos-alumno.ts). */
export const linkDeLaTarea = (origen: string, asignacionId: number) => `${origen}/aulas?tarea=${asignacionId}`

/**
 * L59 (K9) · El link que se manda al recordar una tarea: el del código del grupo o, si es de un curso del instituto, el de la
 * tarea. null: es de un curso y no se sabe la asignación; no hay link para mandar.
 */
export function linkParaRecordar(origen: string, { codigo, asignacionId, delCurso }: { codigo: string; asignacionId?: number | null; delCurso: boolean }): string | null {
  if (!delCurso) return `${origen}/aula/${codigo}`
  return asignacionId ? linkDeLaTarea(origen, asignacionId) : null
}

/** Link que abre WhatsApp con el mensaje ya escrito, para elegir a quién mandárselo. */
export function linkDeWhatsApp(mensaje: string): string {
  return `https://wa.me/?text=${encodeURIComponent(mensaje)}`
}

/**
 * A quién nombrar en el saludo: sólo si en esa materia hay exactamente una
 * persona. Con dos o más, el mismo mensaje va para todos y no lleva nombre.
 */
export function aQuienSaludar(alumnosDeLaMateria: { nombre: string }[]): string | null {
  return alumnosDeLaMateria.length === 1 ? alumnosDeLaMateria[0].nombre : null
}
