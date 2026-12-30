import { tiposPorDefectoDeLaMateria } from '@/lib/autodidacta'
import { captureRouteFailure } from '@/lib/observability'
import { elegirConRepaso, elegirDelBanco, type PreguntaDelBanco } from '@/lib/programas-compartidos-banco-elegir'
import {
  bancoDelProgramaPrendido,
  claveDeTema,
  fuenteDeLaPractica,
  temasDelPrograma,
  type OrigenDeBanco,
  type VerificacionDeBanco,
} from '@/lib/programas-compartidos-banco'
import { bancoEnArmarPrendido } from '@/lib/programas-compartidos-banco-armar'
import {
  materiaParaElBanco,
  preguntasDelTema,
  servidasDe,
  sumarAlBanco,
  tieneLa080,
  type PreguntaParaSumar,
} from '@/lib/programas-compartidos-banco-server'
import { enunciadosErradosEnLaMateria, enunciadosRespondidosEnTareas } from '@/lib/programas-compartidos-banco-tareas-server'
import type { GeneratedQuestion, QuizRequestParams } from '@/lib/quiz-generation'
import { normalizeQuestionText } from '@/lib/question-dedup'
import { TIPOS_VERIFICABLES } from '@/lib/verificar-pregunta'
import type { ProgramUnit, QuestionType } from '@/lib/types'

/**
 * COM2d · La práctica gratis sale del banco del programa (C264, C265, C267). La decisión es de `fuenteDeLaPractica`;
 * esto la une con la base. Todo se apaga sin la variable o sin la 080, y un fallo del banco nunca llega a la alumna:
 * quien llama genera como siempre.
 */

export interface ContextoDelBanco {
  programaId: number
  /** El temario del programa en el servidor: de ahí sale el tema de lo que se repone, nunca del navegador. */
  temario: unknown
  unidades: ProgramUnit[]
  area: string | null
  subject: string
  /** De dónde viene lo que se suma; sin esto, `reposicion`. */
  origen?: OrigenDeBanco
}

/** Hasta cuántas preguntas ya servidas se le pasan al modelo para que no las repita al generar. */
export const MAXIMO_DE_PREVIAS_DEL_BANCO = 40

/** L63 · Con tantas en el banco (o las pedidas, si son menos) la práctica se arma sin la IA, aunque queden cortas. */
export const MINIMO_DE_PRACTICA_SIN_IA = 5

/** El contexto del banco para este pedido, o null si la práctica sale de la generación de siempre. Nunca lanza. */
export async function prepararBanco(i: {
  materiaId: number
  tipo: 'diagnostico' | 'practica' | 'simulacro'
  esInvitadoDelPortal: boolean
  paseVigente: boolean
}): Promise<ContextoDelBanco | null> {
  if (!bancoDelProgramaPrendido()) return null
  try {
    if (!(await tieneLa080())) return null
    const materia = await materiaParaElBanco(i.materiaId)
    if (!materia) return null
    const fuente = fuenteDeLaPractica({
      variablePrendida: true,
      tiene080: true,
      programaId: materia.programaId,
      programaConInstituto: materia.programaConInstituto,
      tipo: i.tipo,
      esInvitadoDelPortal: i.esInvitadoDelPortal,
      paseVigente: i.paseVigente,
    })
    if (fuente !== 'banco') return null
    return { programaId: materia.programaId, temario: materia.temario, unidades: materia.unidades, area: materia.area, subject: materia.subject }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'banco_preparar' })
    return null
  }
}

/**
 * COM2f (C267) · El pase también suma al banco. La práctica o el diagnóstico de una cuenta CON pase vigente se generan personalizados,
 * pero lo verificado va al banco del programa con origen `pase`. Devuelve el contexto solo para sumar (nunca para servir), o null.
 * Mismas puertas que el banco (variable, 080, programa con instituto). Nunca lanza.
 */
export async function prepararSumaDelPase(i: { materiaId: number; tipo: 'diagnostico' | 'practica' | 'simulacro' }): Promise<ContextoDelBanco | null> {
  if (!bancoDelProgramaPrendido()) return null
  try {
    if (!(await tieneLa080())) return null
    const materia = await materiaParaElBanco(i.materiaId)
    if (!materia) return null
    // Con la cuenta sin pase y fuera del portal, la fuente es el banco: esa es la misma puerta de tipo y programa.
    const fuente = fuenteDeLaPractica({
      variablePrendida: true,
      tiene080: true,
      programaId: materia.programaId,
      programaConInstituto: materia.programaConInstituto,
      tipo: i.tipo,
      esInvitadoDelPortal: false,
      paseVigente: false,
    })
    if (fuente !== 'banco') return null
    return { programaId: materia.programaId, temario: materia.temario, unidades: materia.unidades, area: materia.area, subject: materia.subject, origen: 'pase' }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'banco_preparar_pase' })
    return null
  }
}

export type ServidoDelBanco =
  | { ok: true; preguntas: GeneratedQuestion[]; ids: number[] }
  | { ok: false; previasExtra: { question: string }[] }

/**
 * Elige del banco lo que pidió la alumna. Sin `materiaDeRepaso`, todo o nada; con ella (la práctica), L63 (ux81-2): si no
 * alcanza pero cada tema tiene banco, se completa con las que erró y se sirve desde `MINIMO_DE_PRACTICA_SIN_IA`. Los temas se resuelven contra la COPIA de la alumna, por nombre normalizado:
 * si uno no está, no se sirve del banco. Si un tema se agota, `previasExtra` trae lo que ya le salió de los temas pedidos (hasta 40).
 * Puede lanzar si la lectura falla: quien llama genera como hoy.
 */
export async function servirDelBanco(ctx: ContextoDelBanco, userId: string, params: QuizRequestParams, materiaDeRepaso?: number): Promise<ServidoDelBanco> {
  const delasCopia = new Map<string, { id: string; name: string }>()
  for (const u of ctx.unidades) for (const t of u.topics) delasCopia.set(claveDeTema(t.name), { id: t.id, name: t.name })

  const temas: { id: string; name: string }[] = []
  const vistos = new Set<string>()
  for (const t of params.topics) {
    const propio = delasCopia.get(claveDeTema(t.name))
    if (!propio) return { ok: false, previasExtra: [] }
    if (vistos.has(propio.id)) continue
    vistos.add(propio.id)
    temas.push(propio)
  }
  if (temas.length === 0) return { ok: false, previasExtra: [] }

  // Un tipo tildado que no es de la mezcla de la materia no se sirve del banco: se genera como hoy.
  // L59 (K3): sin pase (`soloTipos`) no se sirven otros tipos, ni pedidos a mano.
  const permitido = (t: QuestionType) => !params.soloTipos || params.soloTipos.includes(t)
  const deLaMezcla = tiposPorDefectoDeLaMateria(ctx.area).filter(permitido)
  const mezcla: QuestionType[] = deLaMezcla.length > 0 ? deLaMezcla : ['multiple_choice']
  const pedidos = params.explicitQuestionTypes.filter(permitido)
  if (pedidos.some((t) => !mezcla.includes(t))) return { ok: false, previasExtra: [] }

  const claves = [...new Set(temas.map((t) => claveDeTema(t.name)))]
  const stock: PreguntaDelBanco[] = (await Promise.all(claves.map((c) => preguntasDelTema(ctx.programaId, c)))).flat()
  const servidas = await servidasDe(userId, ctx.programaId)
  const tipos = pedidos.length > 0 ? pedidos : mezcla

  // L11-1: lo que ya respondió en una tarea (quizás salida de este banco) tampoco se le vuelve a servir.
  // C335: solo con el banco en Armar prendido; sin esa llave no se lee nada.
  const deTareas = bancoEnArmarPrendido(process.env) ? await enunciadosRespondidosEnTareas(userId, temas.map((t) => t.name)) : []
  const previas = [...params.previousQuestions, ...deTareas.map((question) => ({ question }))]

  const eleccion = elegirDelBanco({ stock, servidas, previas, temas, cantidad: params.questionCount, tipos, mezcla })
  if (eleccion.ok) return { ok: true, preguntas: eleccion.preguntas, ids: eleccion.ids }

  // Un tema sin nada en el banco no se reemplaza con los otros: se genera.
  if (materiaDeRepaso !== undefined && claves.every((c) => stock.some((s) => s.temaClave === c))) {
    const erradas = new Set((await enunciadosErradosEnLaMateria(userId, materiaDeRepaso)).map(normalizeQuestionText))
    const repasables = stock.filter((c) => erradas.has(normalizeQuestionText(String(c.pregunta.question ?? '')))).map((c) => c.id)
    const armada = elegirConRepaso({ stock, servidas, repasables, previas, temas, cantidad: params.questionCount, tipos, mezcla })
    if (armada.ids.length >= Math.min(params.questionCount, MINIMO_DE_PRACTICA_SIN_IA)) return { ok: true, ...armada }
  }

  const yaServidas = new Set(servidas)
  // La práctica se genera entera, sobre todos los temas pedidos: no repetirle ninguno de lo que ya le salió de ellos.
  const delBanco = stock.filter((c) => yaServidas.has(c.id)).map((c) => String(c.pregunta.question ?? ''))
  const previasExtra = [...delBanco, ...deTareas.filter((e) => !delBanco.includes(e))]
    .filter(Boolean)
    .slice(0, MAXIMO_DE_PREVIAS_DEL_BANCO)
    .map((question) => ({ question }))
  return { ok: false, previasExtra }
}

export interface PreguntaEmitida {
  pregunta: Record<string, unknown>
  sinVerificar?: boolean
}

/**
 * C267 · Lo que de lo emitido puede entrar al banco: solo con `soloVerificadas` prendido, sin `sinVerificar`, y con el tema del
 * TEMARIO DEL PROGRAMA en el servidor (si el nombre no coincide, no entra). La pregunta se guarda sin el tema de la copia.
 */
export function paraReponer(ctx: ContextoDelBanco, emitidas: readonly PreguntaEmitida[], soloVerificadas: boolean, modelo: string): PreguntaParaSumar[] {
  if (!soloVerificadas) return []
  const temas = new Map(temasDelPrograma(ctx.temario).map((t) => [t.temaClave, t]))
  const salida: PreguntaParaSumar[] = []
  for (const e of emitidas) {
    if (e.sinVerificar) continue
    // C469 · Una corta solo entra por el armado, que la revisa: acá quedaría como `no_aplica`, sin revisar.
    if (e.pregunta.type === 'short_answer') continue
    const tema = temas.get(claveDeTema(String(e.pregunta.topicName ?? '')))
    if (!tema) continue
    const { topic: _topic, topicName: _topicName, id: _id, ...limpia } = e.pregunta
    void _topic; void _topicName; void _id
    const verificacion: VerificacionDeBanco = (TIPOS_VERIFICABLES as readonly string[]).includes(String(limpia.type)) ? 'ok' : 'no_aplica'
    salida.push({ unidadNombre: tema.unidadNombre, temaNombre: tema.temaNombre, pregunta: limpia, verificacion, modelo })
  }
  return salida
}

/** Suma lo verificado al banco como `reposicion` (o `pase`, si el contexto lo dice). Nunca lanza: si falla, se captura sin datos de la alumna. */
export async function reponerAlBanco(ctx: ContextoDelBanco, emitidas: readonly PreguntaEmitida[], soloVerificadas: boolean, modelo: string): Promise<void> {
  try {
    const filas = paraReponer(ctx, emitidas, soloVerificadas, modelo)
    if (filas.length > 0) await sumarAlBanco(ctx.programaId, filas, ctx.origen ?? 'reposicion')
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'banco_reponer' })
  }
}

const DIFICULTADES_CONOCIDAS = ['basico', 'intermedio', 'avanzado']

/**
 * ADR §4 · ¿Se puede reponer al banco compartido lo que salga de este pedido? Solo si no trae texto propio del navegador:
 * el invitado (su pedido ya lo reescribió `acotarPedidoDelInvitado`) o una cuenta con `pedagogyContext` vacío, `subject` igual al de la
 * base, `subjectUnits` solo con unidades y temas de su copia, ninguna `previousQuestions` propia y una `difficulty` conocida.
 * Lo que el servidor agrega desde el banco a las previas se suma DESPUÉS de llamar a esto.
 */
export function pedidoSinTextoPropio(params: QuizRequestParams, ctx: ContextoDelBanco, esInvitado: boolean): boolean {
  if (esInvitado) return true
  if (params.pedagogyContext && params.pedagogyContext.trim()) return false
  if (claveDeTema(params.subject) !== claveDeTema(ctx.subject)) return false
  if (params.carrera && params.carrera.trim()) return false
  if (!DIFICULTADES_CONOCIDAS.includes(params.difficulty)) return false
  if (params.previousQuestions.some((q) => q?.question && String(q.question).trim())) return false
  const unidades = new Set(ctx.unidades.map((u) => claveDeTema(u.name)))
  const temas = new Set(ctx.unidades.flatMap((u) => u.topics.map((t) => claveDeTema(t.name))))
  for (const u of params.subjectUnits) {
    if (!unidades.has(claveDeTema(String(u.name ?? '')))) return false
    for (const t of u.topics ?? []) if (!temas.has(claveDeTema(String(t.name ?? '')))) return false
  }
  return true
}
