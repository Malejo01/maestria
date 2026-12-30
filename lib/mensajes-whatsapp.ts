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
import { CATEGORIA_POR_DEFECTO } from '@/lib/importar-moodle-constantes'
import { notaDeMejoresIntentos } from '@/lib/dos-poblaciones'
import { pendientesQueCambian } from '@/lib/nota-parcial'
import { notaConEscala } from '@/lib/nota'
import { fechaParaMensaje } from '@/lib/compartir-tarea'
import { sinMarcaDeVersion } from '@/lib/duplicar-tarea'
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

/** EQD4.1 · El título como lo lee el alumno. */
const paraElAlumno = (tarea: string) => sinMarcaDeVersion(tarea.trim())

/** «Hola Lu, te recuerdo la tarea de Fracciones para el jueves 12/12:» + el link. */
export function mensajeRecordatorio({
  nombre,
  tarea,
  hasta,
  link,
  sugerirCuenta = false,
  otras = [],
}: {
  nombre: string | null
  tarea: string
  hasta: Date | null
  link: string
  /** EQC9.3 · Las pendientes de sus otras materias: se nombran en el mismo mensaje. */
  otras?: readonly { tarea: string; hasta: Date | null }[]
  /** BS0b3 · Para un alumno sin cuenta: una línea corta al final que le sugiere guardar su progreso con Google. */
  sugerirCuenta?: boolean
}): string {
  const saludo = M.saludo(nombre ? primerNombre(nombre) : null)
  const frase = otras.length
    ? M.recordatorioDeVarias([{ tarea, hasta }, ...otras].map((t) => ({ tarea: paraElAlumno(t.tarea), fecha: fecha(t.hasta) })))
    : M.recordatorio(paraElAlumno(tarea), fecha(hasta))
  const mensaje = `${saludo}, ${frase}\n${link}`
  return sugerirCuenta ? `${mensaje}\n${GUARDAR_PROGRESO.lineaDeWhatsApp}` : mensaje
}

/** Un solo mensaje para el chat del grupo, con los nombres de los que faltan. */
export function mensajeRecordatorioAlGrupo({ nombres, tarea, hasta, link }: { nombres: string[]; tarea: string; hasta: Date | null; link: string }): string {
  const lista = listaDeNombres(nombres)
  const faltan = nombres.length === 1 ? M.faltaUno(lista) : M.faltan(lista)
  const cuerpo = [`${M.saludo(null)}, ${M.recordatorioGrupo(paraElAlumno(tarea), fecha(hasta))}`, lista ? faltan : null].filter(Boolean).join(' ')
  return `${cuerpo}\n${link}`
}

/** «5,5 de 10»: la nota con coma, un decimal y su escala (BD3). */
export const notaParaMensaje = (nota: number) => notaConEscala(nota)

/** EQH5 · Desde acá «Muy bien, seguí así»: con 6,9 y errores sin nombrar sonaba a que no había nada para mirar. */
const NOTA_PARA_FELICITAR = 8

/** EQB9.6 · Una sola base, con o sin temas flojos: «Hola Lu, hiciste la tarea «X»: tu mejor nota fue 8,5 de 10. Para reforzar: a y b.» (o «Muy bien, seguí así.»). */
export function mensajeComoLeFue({
  nombre,
  tarea,
  mejor,
  reforzar,
  flojos = [],
}: {
  nombre: string | null
  tarea: string
  mejor: number | null
  reforzar: string[]
  /** EQB4.3 · Los temas en los que el alumno está «Flojo» hoy: si la tarea no tocó ninguno, igual se nombran (nunca «seguí así» a quien está flojo). */
  flojos?: string[]
}): string {
  // EQD7.2 · «Importadas» es el relleno del importador, no un tema para repasar.
  const nombrables = (lista: string[]) => [...new Set(lista.map(temaCorto).filter((t) => t && t !== CATEGORIA_POR_DEFECTO))]
  const deLaTarea = nombrables(reforzar)
  const temas = (deLaTarea.length > 0 ? deLaTarea : nombrables(flojos)).slice(0, MAX_TEMAS)
  // Quien tiene algo flojo, aunque no se pueda nombrar, no recibe un «seguí así».
  const hayFlojos = [...reforzar, ...flojos].some(temaCorto)
  // Una nota que no aprueba no va a secas a la familia: se dice que hay temas para repasar.
  const sinNumero = mejor !== null && mejor < NOTA_DE_APROBACION
  const cierre = temas.length > 0 ? M.reforzar(listaConY(temas)) : (!hayFlojos && mejor !== null && mejor >= NOTA_PARA_FELICITAR ? M.seguiAsi : M.seguimos)
  return `${M.saludo(nombre ? primerNombre(nombre) : null)}, ${M.comoLeFue(paraElAlumno(tarea), mejor === null || sinNumero ? null : notaParaMensaje(mejor), sinNumero)} ${cierre}`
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
  temas: string[]
  correctas: number
  calificadas: number
  sinCalificar?: number
  /** EQE2.1: la nota guardada del intento (`score`): con puntajes parciales no sale de los aciertos. */
  nota?: number
  completadoEl: string
  deTarea: boolean
  diagnostico: boolean
  asignacionId: number | null
  /** EQD1.3: la materia del grupo donde se hizo. */
  materiaDelGrupo?: string
}

/**
 * Para la ficha: la última tarea que el alumno hizo (no práctica ni diagnóstico),
 * con la nota que muestra la app (`notaDeMejoresIntentos`: el mejor intento) y los temas flojos que tocó.
 * Devuelve null si todavía no hizo ninguna tarea calificada.
 */
export function ultimaTareaParaContar(
  intentos: IntentoMinimo[],
  temasFlojos: string[] | ((materiaDelGrupo: string | undefined) => string[]),
): { tarea: string; mejor: number | null; reforzar: string[]; flojos?: string[] } | null {
  const deTarea = intentos.filter((i) => i.deTarea && !i.diagnostico && i.tarea)
  if (deTarea.length === 0) return null
  const ultimo = [...deTarea].sort((a, b) => b.completadoEl.localeCompare(a.completadoEl))[0]
  const mismos = deTarea.filter((i) => (ultimo.asignacionId === null ? i === ultimo : i.asignacionId === ultimo.asignacionId))
  // EQD1.3: con la función, solo lo flojo de la materia de esa tarea.
  const deLaMateria = typeof temasFlojos === 'function' ? temasFlojos(ultimo.materiaDelGrupo) : null
  const flojos = new Set((deLaMateria ?? (temasFlojos as string[])).map((t) => t.toLowerCase()))
  const reforzar = [...new Set(mismos.flatMap((i) => i.temas))].filter((t) => flojos.has(t.toLowerCase()))
  return {
    tarea: ultimo.tarea as string,
    // EQB40.1: con la nota todavía parcial no se manda el número.
    mejor: pendientesQueCambian(mismos) > 0 ? null : notaDeMejoresIntentos(mismos),
    reforzar,
    ...(deLaMateria ? { flojos: deLaMateria } : {}),
  }
}
