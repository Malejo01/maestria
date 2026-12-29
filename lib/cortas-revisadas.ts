/**
 * BO3 · La docente revisa una respuesta corta que corrigió la IA (o que quedó sin corregir) y la cambia.
 * Parte pura: la valoración, el payload de `quiz_answers.answer_payload` y la cuenta del intento. Sin base de datos.
 *
 *  - Bien / Mal / Parcial. Parcial cuenta como acierto (`is_correct = true`) y en la nota suma lo que diga
 *    `answer_payload.puntaje` (EQE2.1): la mitad, un cuarto o tres cuartos.
 *  - La marca de la docente va en `answer_payload.corregidaPorDocente`; lo que dijo la IA, en `answer_payload.correccionIa`.
 *  - El intento se recalcula con la MISMA cuenta que `save-result`: lo sin responder cuenta como error y lo sin
 *    calificar sale del denominador.
 */

import { PUNTAJE_PARCIAL, esPuntajeParcial } from '@/lib/answer-grading'

export type Valoracion = 'bien' | 'mal' | 'parcial'
const VALORACIONES: readonly Valoracion[] = ['bien', 'mal', 'parcial']

export const LARGO_NOTA = 300
export const LARGO_MOTIVO = 600

export function esValoracion(v: unknown): v is Valoracion {
  return typeof v === 'string' && (VALORACIONES as readonly string[]).includes(v)
}

/** Parcial cuenta como acierto. */
export function valeComoAcierto(v: Valoracion): boolean {
  return v !== 'mal'
}

// Controles C0 (salvo salto de línea y tabulación) y DEL.
const CONTROLES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

function limpiarTexto(x: unknown, largo: number): string | null {
  if (typeof x !== 'string') return null
  const t = x.replace(CONTROLES, '').trim().slice(0, largo).trim()
  return t.length > 0 ? t : null
}

/** La nota opcional para el alumno: sin controles, recortada; `null` si queda vacía. */
export const limpiarNota = (x: unknown): string | null => limpiarTexto(x, LARGO_NOTA)

type Payload = Record<string, unknown>
const comoPayload = (p: unknown): Payload => (p && typeof p === 'object' && !Array.isArray(p) ? { ...(p as Payload) } : {})

export interface MarcaDelDocente {
  valoracion: Valoracion
  nota: string | null
  el: string
}

export interface CorreccionIa {
  isCorrect: boolean
  /** El motivo que vio el alumno; `null` si no quedó guardado (respuestas anteriores a la 070). */
  feedback: string | null
  /** EQE2.1: la dio por parcial. */
  parcial?: true
}

/** El payload después de revisarla: conserva todo, pone la marca y, si estaba sin calificar, deja de estarlo. */
export function payloadRevisado(payload: unknown, valoracion: Valoracion, nota: string | null, ahora: Date, puntaje?: unknown): Payload {
  const base = comoPayload(payload)
  // Una «Parcial» de antes suma entera: con `puntaje: 1` la docente la deja como está (por ejemplo, para cambiar solo la nota).
  const sigueEntera = puntaje === 1 && base.puntaje === undefined && leerMarcaDelDocente(payload)?.valoracion === 'parcial'
  delete base.puntaje
  if (valoracion === 'parcial' && !sigueEntera) base.puntaje = esPuntajeParcial(puntaje) ? puntaje : PUNTAJE_PARCIAL
  delete base.gradingStatus
  delete base.gradingReason
  const marca: MarcaDelDocente = { valoracion, nota: limpiarNota(nota), el: ahora.toISOString() }
  return { ...base, corregidaPorDocente: marca }
}

export function leerMarcaDelDocente(payload: unknown): MarcaDelDocente | null {
  const m = comoPayload(payload).corregidaPorDocente as Partial<MarcaDelDocente> | undefined
  if (!m || typeof m !== 'object' || !esValoracion(m.valoracion)) return null
  return { valoracion: m.valoracion, nota: limpiarNota(m.nota), el: typeof m.el === 'string' ? m.el : '' }
}

export function leerCorreccionIa(payload: unknown): CorreccionIa | null {
  const c = comoPayload(payload).correccionIa as Partial<CorreccionIa> | undefined
  if (!c || typeof c !== 'object' || typeof c.isCorrect !== 'boolean') return null
  return { isCorrect: c.isCorrect, feedback: typeof c.feedback === 'string' ? c.feedback : null, ...(c.parcial === true ? { parcial: true as const } : {}) }
}

export type EstadoDeLaCorta = 'revisada' | 'ia' | 'sin-calificar' | 'sola'

/**
 * En qué estado está una corta de una tarea:
 *  - `revisada`: la docente ya la valoró (se puede cambiar);
 *  - `ia`: la corrigió la IA (con la marca nueva) o es una anterior que quedó incorrecta (se ofrece para revisar);
 *  - `sin-calificar`: la IA no pudo corregirla;
 *  - `sola`: una correcta sin marca de IA: la resolvió la corrección local, no hay nada que revisar.
 */
export function estadoDeLaCorta(payload: unknown, isCorrect: boolean | null): EstadoDeLaCorta {
  if (leerMarcaDelDocente(payload)) return 'revisada'
  if (isCorrect === null) return 'sin-calificar'
  if (comoPayload(payload).gradingStatus === 'ungraded') return 'sin-calificar'
  if (leerCorreccionIa(payload)) return 'ia'
  return isCorrect ? 'sola' : 'ia'
}

/**
 * LA definición de «espera la mirada de la docente»: una corta de una tarea que NO quedó correcta (la IA la dio por mala,
 * no pudo corregirla, o es de antes de BO3) o que la IA dio por parcial (suma la mitad), y que ella todavía no revisó. Lo que la IA dio por bueno se puede cambiar,
 * pero no avisa. En SQL la usan el contador de «Hoy» y la lista (`CONDICION_ESPERA` en `cortas-revisadas-server.ts`);
 * acá, la lista y la pestaña. Un test cruza las tres.
 */
export function esperaRevisionDeLaFila(payload: unknown, isCorrect: boolean | null): boolean {
  return leerMarcaDelDocente(payload) === null && (isCorrect !== true || restaPorParcial(payload))
}

/** EQE2.1 · La IA la dio por parcial y suma menos que entera: la docente tiene que enterarse. Las de antes (sin `puntaje`) suman enteras. */
function restaPorParcial(payload: unknown): boolean {
  const p = comoPayload(payload)
  return (p.correccionIa as { parcial?: unknown } | null | undefined)?.parcial === true && typeof p.puntaje === 'number'
}

/** Lo mismo, sobre una corta ya armada para la pantalla (`estado` y `correcta`). */
export function esperaRevision(c: { estado: EstadoDeLaCorta; correcta: boolean | null; ia?: { parcial?: true } | null; puntaje?: number }): boolean {
  return c.estado !== 'revisada' && (c.correcta !== true || (c.ia?.parcial === true && c.puntaje !== undefined))
}

/** Con qué viene marcada la corrección: lo que ya valoró la docente, o lo que dijo la IA; nada si no corrigió. */
export function valoracionInicial(c: { marca: { valoracion: Valoracion } | null; correcta: boolean | null; ia?: { parcial?: true } | null }): Valoracion | null {
  if (c.marca) return c.marca.valoracion
  if (c.correcta === null) return null
  if (c.ia?.parcial) return 'parcial'
  return c.correcta ? 'bien' : 'mal'
}

/** CE3 · Con lo que dijo la IA: la valoración que ya propuso («Estoy de acuerdo con la IA» guarda exactamente esa); `null` si no hay dato. */
export function valoracionDeLaIa(ia: { isCorrect: boolean; parcial?: true } | null): Valoracion | null {
  if (!ia) return null
  if (ia.parcial) return 'parcial'
  return ia.isCorrect ? 'bien' : 'mal'
}

export interface ConfirmablesDelGrupo<T> {
  /** Las respuestas que se pueden confirmar de una vez, cada una con la valoración que ya propuso la IA. */
  items: { respuesta: T; valoracion: Valoracion }[]
  conteo: { bien: number; mal: number; parcial?: number }
}

/**
 * CP3 · Las respuestas de un grupo que esperan revisión y tienen un veredicto guardado de la IA: «Estoy de acuerdo con la IA en
 * las N de esta pregunta» guarda exactamente ese veredicto (el parcial de la IA, parcial). No muta la entrada.
 */
export function confirmablesDelGrupo<T extends { estado: EstadoDeLaCorta; correcta: boolean | null; ia: { isCorrect: boolean; parcial?: true } | null }>(respuestas: readonly T[]): ConfirmablesDelGrupo<T> {
  const items: ConfirmablesDelGrupo<T>['items'] = []
  const conteo: ConfirmablesDelGrupo<T>['conteo'] = { bien: 0, mal: 0 }
  for (const respuesta of respuestas) {
    if (!esperaRevision(respuesta)) continue
    const valoracion = valoracionDeLaIa(respuesta.ia)
    if (!valoracion) continue
    items.push({ respuesta, valoracion })
    if (valoracion === 'bien') conteo.bien += 1
    else if (valoracion === 'mal') conteo.mal += 1
    else conteo.parcial = (conteo.parcial ?? 0) + 1
  }
  return { items, conteo }
}

export interface GrupoDePregunta<T> {
  clave: string
  consigna: string
  tarea: string
  respuestas: T[]
}

/** CE3 · Agrupa por pregunta (misma consigna en la misma tarea: por `assignmentId`, no por título): una vez la pregunta, debajo sus respuestas. Conserva el orden de aparición. */
export function agruparPorPregunta<T extends { consigna: string; tarea: string; assignmentId: number }>(cortas: readonly T[]): GrupoDePregunta<T>[] {
  const grupos = new Map<string, GrupoDePregunta<T>>()
  for (const c of cortas) {
    const clave = `${c.assignmentId}\u0000${c.consigna.replace(/\s+/g, ' ').trim()}`
    const g = grupos.get(clave)
    if (g) g.respuestas.push(c)
    else grupos.set(clave, { clave, consigna: c.consigna, tarea: c.tarea, respuestas: [c] })
  }
  return [...grupos.values()]
}

/** EQB40.2 · El 404 de revisar la corta de quien ya no está en el grupo: la pantalla saca la tarjeta. */
export const CODIGO_ALUMNO_QUITADO = 'alumno_quitado'
