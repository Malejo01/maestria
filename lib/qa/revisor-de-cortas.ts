/**
 * L22-a (C419, C420) · La tercera vía de las cortas, medida pero no prendida: un revisor que mira si una respuesta corta
 * admite varias respuestas, si es ambigua, si le falta información o si le faltan aceptadas; qué se haría con cada una, y cómo
 * se lee la medición. Puro: sin base y sin IA. La corre `scripts/revisar-cortas-del-banco.ts`; el armado del banco no lo usa.
 */
import { z } from 'zod'
import { normalizeAnswerText } from '../short-answer-grading'

export const SISTEMA_DEL_REVISOR_DE_CORTAS =
  'Sos un revisor que controla preguntas de respuesta corta antes de que entren a un banco de estudio. El alumno escribe su respuesta ' +
  'y se compara con "respuestas_aceptadas" sin distinguir mayúsculas, tildes ni puntuación final. Resolvé la pregunta vos primero. ' +
  'Si trae "grafico", el alumno ve dibujadas las curvas de esas expresiones en ese dominio: usalo como parte de la consigna. ' +
  'admite_varias = true si hay más de una respuesta correcta además de las variantes de escritura de las aceptadas. ' +
  'faltan_aceptadas = hasta 5 formas cortas, tal como las escribiría un alumno, que son correctas sin duda y no están en la lista ' +
  '(sinónimos, otra notación, otro nombre de lo mismo); vacía si no falta ninguna. Nunca sumes una respuesta incompleta, aproximada o dudosa. ' +
  'ambigua = true si la consigna admite otra lectura razonable que cambia la respuesta, o si las respuestas correctas son tantas ' +
  'que ninguna lista las cubre: agregar aceptadas no la arregla. ' +
  'falta_informacion = true si la consigna pide o menciona algo que no está (un texto, un gráfico, un dato, un caso). ' +
  'Marcá un defecto sólo si estás seguro. En "motivo", una línea corta con el defecto (vacía si no hay ninguno), sin copiar el enunciado.'

const MAXIMO_DE_ACEPTADAS_NUEVAS = 5

export const esquemaDeLaRevision = z.object({
  admite_varias: z.boolean(),
  ambigua: z.boolean(),
  falta_informacion: z.boolean(),
  faltan_aceptadas: z.array(z.string()).max(MAXIMO_DE_ACEPTADAS_NUEVAS).describe('Hasta 5; vacía si no falta ninguna'),
  motivo: z.string().describe('Una línea; vacía si no hay defectos'),
})

export interface Revision {
  admiteVarias: boolean
  ambigua: boolean
  faltaInformacion: boolean
  faltanAceptadas: string[]
  motivo: string
}

/** `null` si lo que volvió no tiene la forma pedida: esa pregunta queda sin revisar. */
export function parsearRevision(objeto: unknown): Revision | null {
  const r = esquemaDeLaRevision.safeParse(objeto)
  if (!r.success) return null
  const v = r.data
  return {
    admiteVarias: v.admite_varias,
    ambigua: v.ambigua,
    faltaInformacion: v.falta_informacion,
    faltanAceptadas: v.faltan_aceptadas,
    motivo: v.motivo.replace(/\s+/g, ' ').trim(),
  }
}

const aceptadasDe = (pregunta: Record<string, unknown>): string[] => (Array.isArray(pregunta.acceptedAnswers) ? pregunta.acceptedAnswers.map(String) : [])

/** Las que propone el revisor y la corrección no daría ya por iguales a otra (ni a las de la lista ni entre ellas). */
function aceptadasNuevas(pregunta: Record<string, unknown>, revision: Revision): string[] {
  const vistas = new Set(aceptadasDe(pregunta).map(normalizeAnswerText))
  const nuevas: string[] = []
  for (const cruda of revision.faltanAceptadas) {
    const clave = normalizeAnswerText(cruda)
    if (!clave || vistas.has(clave)) continue
    vistas.add(clave)
    nuevas.push(cruda.trim())
  }
  return nuevas
}

export type Accion = 'retirar' | 'completar' | 'dejar'

export function accionDeLaRevision(pregunta: Record<string, unknown>, revision: Revision): Accion {
  if (revision.ambigua || revision.faltaInformacion) return 'retirar'
  return aceptadasNuevas(pregunta, revision).length > 0 ? 'completar' : 'dejar'
}

/** La pregunta con las aceptadas nuevas, en una copia. */
export function aplicarRevision<T extends Record<string, unknown>>(pregunta: T, revision: Revision): T & { acceptedAnswers: string[] } {
  return { ...pregunta, acceptedAnswers: [...aceptadasDe(pregunta), ...aceptadasNuevas(pregunta, revision)] }
}

// ─── C420 · Cómo se lee, escrito antes de medir: no se toca después de correr ────────────────────────────────

/** Retira o completa al menos 4 de cada 5 que el juez marca en la original. */
export const C420_ATACADAS_DE_CADA = { atacadas: 4, de: 5 } as const
/** Retira como mucho 1 de cada 5 (20 %) de las sanas. */
export const C420_SANAS_RETIRADAS_COMO_MUCHO = { retiradas: 1, de: 5 } as const
// La tercera: ninguna completada vuelve con «más de una correcta» ni la frenan las reglas del banco.

export interface VeredictoDeCorta {
  errorDeClave: boolean
  errorDeConsigna: boolean
  masDeUnaCorrecta: boolean
}

export interface CortaMedida {
  /** `null`: el revisor no llegó a responder. */
  accion: Accion | null
  /** El del juez sobre la original; `null` si quedó sin juzgar. */
  veredicto: VeredictoDeCorta | null
  /** Solo de las completadas. */
  revisada?: { veredicto: VeredictoDeCorta | null; motivoDeNoApta: string | null }
}

export interface ResumenDeLaTerceraVia {
  total: number
  retiradas: number
  completadas: number
  dejadas: number
  sinRevisar: number
  /** Las que el juez marca en la original (clave o consigna). */
  marcadas: number
  marcadasAtacadas: number
  sanas: number
  sanasRetiradas: number
  /** Originales sin veredicto. */
  sinJuzgar: number
  completadasJuzgadas: number
  completadasSinJuzgar: number
  completadasConMasDeUna: number
  /** Con error de clave o de consigna que no es «más de una correcta»: se informa, C420 no lo pide. */
  completadasConOtroError: number
  completadasFrenadas: number
}

export function resumirLaTerceraVia(filas: CortaMedida[]): ResumenDeLaTerceraVia {
  const cuantas = (si: (f: CortaMedida) => unknown) => filas.filter(si).length
  const conError = (v: VeredictoDeCorta) => v.errorDeClave || v.errorDeConsigna
  const marcada = (f: CortaMedida) => !!f.veredicto && conError(f.veredicto)
  const sana = (f: CortaMedida) => !!f.veredicto && !conError(f.veredicto)
  const completada = (f: CortaMedida) => f.accion === 'completar'
  return {
    total: filas.length,
    retiradas: cuantas((f) => f.accion === 'retirar'),
    completadas: cuantas(completada),
    dejadas: cuantas((f) => f.accion === 'dejar'),
    sinRevisar: cuantas((f) => f.accion === null),
    marcadas: cuantas(marcada),
    marcadasAtacadas: cuantas((f) => marcada(f) && (f.accion === 'retirar' || f.accion === 'completar')),
    sanas: cuantas(sana),
    sanasRetiradas: cuantas((f) => sana(f) && f.accion === 'retirar'),
    sinJuzgar: cuantas((f) => !f.veredicto),
    completadasJuzgadas: cuantas((f) => completada(f) && f.revisada?.veredicto),
    completadasSinJuzgar: cuantas((f) => completada(f) && !f.revisada?.veredicto),
    completadasConMasDeUna: cuantas((f) => completada(f) && f.revisada?.veredicto?.masDeUnaCorrecta),
    completadasConOtroError: cuantas((f) => {
      const v = completada(f) ? f.revisada?.veredicto : null
      return !!v && conError(v) && !v.masDeUnaCorrecta
    }),
    completadasFrenadas: cuantas((f) => completada(f) && f.revisada?.motivoDeNoApta),
  }
}

export interface LecturaDeLaTerceraVia {
  /** «sin datos» si algo quedó sin medir o el juez no marcó ninguna. */
  lectura: 'se recomienda' | 'no se recomienda' | 'sin datos'
  ataca: boolean
  cuidaLasSanas: boolean
  completaBien: boolean
}

export function leerLaTerceraVia(r: ResumenDeLaTerceraVia): LecturaDeLaTerceraVia {
  // En enteros: 4 de 5 justo tiene que pasar.
  const ataca = r.marcadasAtacadas * C420_ATACADAS_DE_CADA.de >= r.marcadas * C420_ATACADAS_DE_CADA.atacadas
  const cuidaLasSanas = r.sanasRetiradas * C420_SANAS_RETIRADAS_COMO_MUCHO.de <= r.sanas * C420_SANAS_RETIRADAS_COMO_MUCHO.retiradas
  // C420 (ajuste de la revisión, antes de correr): una completada que vuelve con cualquier otro error (clave mal, sigue ambigua) también frena.
  const completaBien = r.completadasConMasDeUna === 0 && r.completadasConOtroError === 0 && r.completadasFrenadas === 0
  const faltan = r.sinRevisar + r.sinJuzgar + r.completadasSinJuzgar > 0 || r.marcadas === 0
  const lectura = faltan ? 'sin datos' : ataca && cuidaLasSanas && completaBien ? 'se recomienda' : 'no se recomienda'
  return { lectura, ataca, cuidaLasSanas, completaBien }
}
