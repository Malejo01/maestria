/**
 * AO5 · Los mensajes de WhatsApp que el docente manda a mano: recordar una
 * tarea (a uno o a los que faltan) y contar cómo le fue. Funciones puras: el
 * docente toca, se abre WhatsApp con el texto listo y él decide mandarlo.
 *
 * Todavía no se guarda un teléfono por alumno: sin número el link abre
 * `wa.me/?text=` y WhatsApp deja elegir a quién. Si algún día hay número, va
 * en `telefono` y no cambia nada más.
 */
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { notaDeMejoresIntentos } from '@/lib/dos-poblaciones'
import { notaConEscala } from '@/lib/nota'
import { fechaParaMensaje } from '@/lib/compartir-tarea'
import { GUARDAR_PROGRESO, MENSAJES_WHATSAPP as M } from '@/lib/textos'

/** Hasta cuántos nombres entran en el mensaje del grupo antes de decir «y N más». */
export const MAX_NOMBRES = 12
const MAX_TEMAS = 2

/** AO7 · El nombre corto de un tema: hasta el primer «:» o «.», sin puntuación al final. */
export const temaCorto = (tema: string) => (tema.split(/[:.]/)[0] ?? '').trim()

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? ''

/** «Ana, Beto y Cami»; con muchos, «Ana, Beto, … y 5 más». */
export function listaDeNombres(nombres: string[]): string {
  const lista = nombres.map(primerNombre).filter(Boolean)
  if (lista.length === 0) return ''
  const mostrados = lista.slice(0, MAX_NOMBRES)
  const resto = lista.length - mostrados.length
  if (resto > 0) return `${mostrados.join(', ')} ${M.yMas(resto)}`
  if (mostrados.length === 1) return mostrados[0]
  return `${mostrados.slice(0, -1).join(', ')} ${M.y} ${mostrados[mostrados.length - 1]}`
}

const fecha = (hasta: Date | null) => (hasta ? fechaParaMensaje(hasta) : null)

/** «Hola Lu, te recuerdo la tarea de Fracciones para el jueves 12/12:» + el link. */
export function mensajeRecordatorio({
  nombre,
  tarea,
  hasta,
  link,
  sugerirCuenta = false,
}: {
  nombre: string | null
  tarea: string
  hasta: Date | null
  link: string
  /** BS0b3 · Para un alumno sin cuenta: una línea corta al final que le sugiere guardar su progreso con Google. */
  sugerirCuenta?: boolean
}): string {
  const saludo = M.saludo(nombre ? primerNombre(nombre) : null)
  const mensaje = `${saludo}, ${M.recordatorio(tarea.trim(), fecha(hasta))}\n${link}`
  return sugerirCuenta ? `${mensaje}\n${GUARDAR_PROGRESO.lineaDeWhatsApp}` : mensaje
}

/** Un solo mensaje para el chat del grupo, con los nombres de los que faltan. */
export function mensajeRecordatorioAlGrupo({ nombres, tarea, hasta, link }: { nombres: string[]; tarea: string; hasta: Date | null; link: string }): string {
  const lista = listaDeNombres(nombres)
  const faltan = nombres.length === 1 ? M.faltaUno(lista) : M.faltan(lista)
  const cuerpo = [`${M.saludo(null)}, ${M.recordatorioGrupo(tarea.trim(), fecha(hasta))}`, lista ? faltan : null].filter(Boolean).join(' ')
  return `${cuerpo}\n${link}`
}

/** «5,5 de 10»: la nota con coma, un decimal y su escala (BD3). */
export const notaParaMensaje = (nota: number) => notaConEscala(nota)

/** «Hola Lu, hiciste la tarea de X. Tu mejor nota fue 8,5. Para reforzar: a y b.» */
export function mensajeComoLeFue({
  nombre,
  tarea,
  mejor,
  reforzar,
  materia,
  aciertos,
  flojos = [],
}: {
  nombre: string | null
  tarea: string
  mejor: number | null
  reforzar: string[]
  /** BM2b: la materia (va en lugar del título de la tarea, que suele ser «Matemática · tarea del 10/12»). */
  materia?: string | null
  /** BM2b: cuántas acertó en esa tarea. */
  aciertos?: { correctas: number; total: number } | null
  /** EQB4.3 · Los temas en los que el alumno está «Flojo» hoy: si la tarea no tocó ninguno, igual se nombran (nunca «seguí así» a quien está flojo). */
  flojos?: string[]
}): string {
  const deLaTarea = [...new Set(reforzar.map(temaCorto).filter(Boolean))]
  const temas = (deLaTarea.length > 0 ? deLaTarea : [...new Set(flojos.map(temaCorto).filter(Boolean))]).slice(0, MAX_TEMAS)
  // BM2b: sin temas flojos y con los aciertos a mano, se cuenta cuántas acertó (no «hay temas para repasar», que no es cierto).
  if (temas.length === 0 && aciertos && aciertos.total > 0) {
    const cierreSinTemas = mejor !== null && mejor >= NOTA_DE_APROBACION ? M.seguiAsi : M.seguimos
    return `${M.saludo(nombre ? primerNombre(nombre) : null)}, ${M.acertaste((materia?.trim() || tarea.trim()), aciertos.correctas, aciertos.total)} ${cierreSinTemas}`
  }
  // Una nota que no aprueba no va a secas a la familia: se dice que hay temas para repasar.
  const sinNumero = mejor !== null && mejor < NOTA_DE_APROBACION
  const cierre = temas.length > 0 ? M.reforzar(listaConY(temas)) : (mejor !== null && mejor >= NOTA_DE_APROBACION ? M.seguiAsi : M.seguimos)
  return `${M.saludo(nombre ? primerNombre(nombre) : null)}, ${M.comoLeFue(tarea.trim(), mejor === null || sinNumero ? null : notaParaMensaje(mejor), sinNumero)} ${cierre}`
}

function listaConY(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} ${M.y} ${items[items.length - 1]}`
}

/** Sólo dígitos del teléfono (wa.me no acepta +, espacios ni guiones). */
export const soloDigitos = (telefono: string) => telefono.replace(/\D+/g, '')

/** `wa.me/<número>?text=` con teléfono; `wa.me/?text=` sin él. */
export function linkDeWhatsAppA(mensaje: string, telefono?: string | null): string {
  const numero = telefono ? soloDigitos(telefono) : ''
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
}

interface IntentoMinimo {
  tarea: string | null
  materia?: string
  temas: string[]
  correctas: number
  calificadas: number
  completadoEl: string
  deTarea: boolean
  diagnostico: boolean
  asignacionId: number | null
}

/**
 * Para la ficha: la última tarea que el alumno hizo (no práctica ni diagnóstico),
 * con la nota que muestra la app (`notaDeMejoresIntentos`: el mejor intento) y los temas flojos que tocó.
 * Devuelve null si todavía no hizo ninguna tarea calificada.
 */
export function ultimaTareaParaContar(
  intentos: IntentoMinimo[],
  temasFlojos: string[],
): { tarea: string; mejor: number | null; reforzar: string[]; materia: string | null; aciertos: { correctas: number; total: number } | null } | null {
  const deTarea = intentos.filter((i) => i.deTarea && !i.diagnostico && i.tarea)
  if (deTarea.length === 0) return null
  const ultimo = [...deTarea].sort((a, b) => b.completadoEl.localeCompare(a.completadoEl))[0]
  const mismos = deTarea.filter((i) => (ultimo.asignacionId === null ? i === ultimo : i.asignacionId === ultimo.asignacionId))
  const flojos = new Set(temasFlojos.map((t) => t.toLowerCase()))
  const reforzar = [...new Set(mismos.flatMap((i) => i.temas))].filter((t) => flojos.has(t.toLowerCase()))
  return {
    tarea: ultimo.tarea as string,
    mejor: notaDeMejoresIntentos(mismos),
    reforzar,
    materia: ultimo.materia?.trim() || null,
    aciertos: ultimo.calificadas > 0 ? { correctas: ultimo.correctas, total: ultimo.calificadas } : null,
  }
}
