import type { EstadoDeLaRevision } from '@/lib/borrador-docente'
import type { EstadoGeneracion, PreguntaEnVivo } from '@/lib/generacion-en-vivo'
import { contenidoParaComparar } from '@/lib/question-dedup'
import { stableStringify } from '@/lib/stable-json'
import { REVISAR_CUESTIONARIO } from '@/lib/textos'
import type { Question, TeacherQuiz } from '@/lib/types'

/**
 * AM5 · Lo puro de «Primero revisar, después guardar» (parte 2): armar los
 * pedidos y leer las respuestas. El contenedor (components/docente/revision-en-vivo.tsx)
 * sólo los conecta con la pantalla y con el hook de generación.
 */

type Modo = 'teorico' | 'practico' | 'mixto'

/** Lo que el hook llama «inactivo» (todavía no empezó) se ve como «generando». */
export function estadoDeLaPantalla(estado: EstadoGeneracion): EstadoDeLaRevision {
  return estado === 'inactivo' ? 'generando' : estado
}

/** Lo que pinta la pantalla: el número que se ve es la posición (1, 2, 3…), no el índice del stream. */
export function paraLaPantalla(preguntas: PreguntaEnVivo[]): { id: string; indice: number; pregunta: Question; sinVerificar?: boolean }[] {
  return preguntas.map((p, i) => ({ id: p.id, indice: i + 1, pregunta: p.pregunta, ...(p.sinVerificar ? { sinVerificar: true } : {}) }))
}

/** Cambia cuando cambia alguna pregunta (para saber si hay algo que guardar). */
export function firmaDeLasPreguntas(preguntas: PreguntaEnVivo[]): string {
  return stableStringify(preguntas.map((p) => p.pregunta))
}

export interface DatosDelPedido {
  subject: string
  subjectSource?: string
  subjectUnits?: unknown[]
  nivel?: string
  grado?: string
  carrera?: string
  difficulty?: string
  topics: { id: string; name: string }[]
  mode: Modo
  /** Las que faltan generar (ya sin las del banco). */
  questionCount: number
  questionTypes?: string[]
  /** W1: las elegidas del banco; la IA no las repite. */
  delBanco?: Record<string, unknown>[]
  pedagogyContext?: string
  previousQuestionIds?: string[]
  teacherProgramId?: number
  classroomId?: number
}

/**
 * El cuerpo de /api/generate-quiz del docente: el mismo de siempre, con `mode`
 * tal cual (el mixto va en UNA llamada).
 */
export function cuerpoDeGeneracion(d: DatosDelPedido): Record<string, unknown> {
  return {
    subject: d.subject,
    subjectSource: d.subjectSource || 'core',
    subjectUnits: d.subjectUnits || [],
    nivel: d.nivel,
    grado: d.grado,
    ...(d.carrera ? { carrera: d.carrera } : {}),
    difficulty: d.difficulty || 'intermedio',
    topics: d.topics,
    mode: d.mode,
    questionCount: d.questionCount,
    ...(d.questionTypes ? { questionTypes: d.questionTypes } : {}),
    ...(d.delBanco && d.delBanco.length > 0
      ? { previousQuestions: d.delBanco.map((q) => ({ question: String(q.question ?? '') })) }
      : {}),
    pedagogyContext: d.pedagogyContext,
    previousQuestionIds: d.previousQuestionIds ?? [],
    ...(d.teacherProgramId ? { teacherProgramId: d.teacherProgramId } : {}),
    ...(d.classroomId ? { origen: 'practica-grupo' } : {}),
  }
}

/** «+ Agregar otra pregunta»: una más, sin repetir lo que ya hay. */
export function cuerpoParaAgregarUna(cuerpo: Record<string, unknown>, preguntas: PreguntaEnVivo[]): Record<string, unknown> {
  const anteriores = Array.isArray(cuerpo.previousQuestions) ? (cuerpo.previousQuestions as unknown[]) : []
  return {
    ...cuerpo,
    questionCount: 1,
    previousQuestions: [...anteriores, ...preguntas.map((p) => ({ question: contenidoParaComparar(p.pregunta as never) }))],
    tiposAGarantizar: [],
  }
}

/** El mismo pedido para un borrador que se retoma (no hay formulario: sale del cuestionario y de su materia). */
export function cuerpoParaAgregarAlBorrador(
  quiz: Pick<TeacherQuiz, 'subjectName' | 'selectedTopics' | 'mode' | 'pedagogyContext' | 'teacherProgramId'>,
  programa: { units?: unknown[]; nivel?: string | null; grado?: string | null } | null | undefined,
): Record<string, unknown> {
  return cuerpoDeGeneracion({
    subject: quiz.subjectName,
    subjectSource: 'teacher',
    subjectUnits: programa?.units,
    nivel: programa?.nivel ?? undefined,
    grado: programa?.grado ?? undefined,
    topics: quiz.selectedTopics,
    mode: quiz.mode,
    questionCount: 1,
    pedagogyContext: quiz.pedagogyContext,
    teacherProgramId: quiz.teacherProgramId,
  })
}

/** LS15 · «Matemática · tarea del 6/12»: corto, sin el modo ni el año. Acepta la fecha completa («6/12/2026») y la acorta. */
export function tituloDelCuestionario(materia: string, _modo: Modo, fecha: string): string {
  const diaYMes = fecha.split('/').slice(0, 2).join('/')
  return `${materia} · tarea del ${diaYMes}`
}

/**
 * BM2f · El nombre sugerido de una tarea: «{materia} · {tipo principal} · {fecha}». El tipo principal es el que más
 * preguntas tiene (en empate, el que apareció primero); sin preguntas, «preguntas». La fecha va en día/mes.
 */
export function nombreSugeridoDeLaTarea(materia: string, preguntas: Pick<Question, 'type'>[], fecha: string): string {
  const cuentas = new Map<string, number>()
  for (const p of preguntas) cuentas.set(p.type, (cuentas.get(p.type) ?? 0) + 1)
  let principal: string | null = null
  for (const [tipo, n] of cuentas) if (principal === null || n > (cuentas.get(principal) ?? 0)) principal = tipo
  const tipo = (principal && REVISAR_CUESTIONARIO.tiposPrincipales[principal]) || REVISAR_CUESTIONARIO.tipoPrincipalGenerico
  return `${materia} · ${tipo} · ${fecha.split('/').slice(0, 2).join('/')}`
}

/** El POST que crea el borrador al llegar la primera pregunta. */
export function cuerpoDelBorrador(d: {
  teacherProgramId: number
  titulo: string
  materia: string
  mode: Modo
  topics: { id: string; name: string }[]
  questions: Question[]
  pedagogyContext?: string
}): Record<string, unknown> {
  return {
    teacherProgramId: d.teacherProgramId,
    title: d.titulo,
    subjectName: d.materia,
    mode: d.mode,
    status: 'saved',
    selectedTopics: d.topics,
    questionCount: d.questions.length,
    questions: d.questions,
    pedagogyContext: d.pedagogyContext,
    borrador: true,
  }
}

/**
 * Lo que devolvió el POST: el id y si quedó como borrador. Sin la 058 `borrador`
 * vuelve null y el cuestionario quedó guardado como listo.
 */
export function leerBorradorCreado(data: unknown): { id: number; esBorrador: boolean } | null {
  const quiz = (data as { quiz?: { id?: unknown; borrador?: unknown } } | null)?.quiz
  const id = Number(quiz?.id)
  if (!quiz || !Number.isInteger(id) || id <= 0) return null
  return { id, esBorrador: quiz.borrador === 'true' || quiz.borrador === true }
}
