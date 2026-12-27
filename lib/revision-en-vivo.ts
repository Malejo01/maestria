import type { EstadoDeLaRevision } from '@/lib/borrador-docente'
import type { EstadoGeneracion, PreguntaEnVivo } from '@/lib/generacion-en-vivo'
import { contenidoParaComparar } from '@/lib/question-dedup'
import { stableStringify } from '@/lib/stable-json'
import { MIS_TAREAS, REVISAR_CUESTIONARIO, SIN_TEMA } from '@/lib/textos'
import { TOPES_DOCENTE } from '@/lib/topes-docente'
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

/** L14-a · El tema de relleno de una tarea armada sin ningún tema del temario: el servidor exige al menos uno, pero a la IA no se le pide. */
export const ID_SIN_TEMA = 'sin-tema'
export const soloSinTema = (temas: readonly { id?: string }[] | null | undefined): boolean => Boolean(temas?.length) && temas!.every((t) => t?.id === ID_SIN_TEMA)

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
): Record<string, unknown> | null {
  // L14-a: sin ningún tema real no hay sobre qué pedir otra.
  if (soloSinTema(quiz.selectedTopics)) return null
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

/** El tema, corto: hasta el primer «:» o «.» y no más de 40 caracteres. */
const temaCorto = (tema: string) => tema.split(/[:.]/)[0].trim().slice(0, 40).trim()

/**
 * BM2k · El nombre sugerido de una tarea, ÚNICO en todos lados (subtítulo, borrador y campo de nombre):
 * «{materia} · {tema principal} · {día/mes}». El tema principal es el primero que se eligió; con más, «… Tema y 2 temas más …»; sin temas, «preguntas».
 * Si ya hay una tarea con ese nombre (`existentes`, la lista que el cliente ya tiene), se suma « (2)», « (3)»…
 */
export function nombreSugeridoDeLaTarea(
  materia: string,
  temas: readonly string[],
  fecha: string,
  existentes: readonly string[] = [],
  /** CE6 · Si la tarea se arma para un alumno: «Para {nombre} · {temas} · {día/mes}» (en lugar de la materia y el primer tema). */
  paraAlumno?: string | null,
): string {
  const dia = fecha.split('/').slice(0, 2).join('/')
  // L14-a: «Sin tema» no es un tema para nombrar la tarea.
  temas = temas.filter((t) => t !== SIN_TEMA)
  if (paraAlumno) {
    const cortos = temas.map((t) => temaCorto(t)).filter(Boolean).slice(0, 2)
    const enFrase = cortos.length === 0 ? REVISAR_CUESTIONARIO.tipoPrincipalGenerico : cortos.join(' y ')
    const cola = ` · ${enFrase} · ${dia}`
    const inicio = `Para ${paraAlumno}`.slice(0, Math.max(0, TOPES_DOCENTE.titulo - 10 - cola.length)).trim()
    return repetido(`${inicio}${cola}`, existentes)
  }
  // Dos temas que se acortan igual («Verbos: regulares» y «Verbos: irregulares») son uno solo para el nombre.
  const distintos = temas.map(temaCorto).filter((t, i, todos) => t !== '' && todos.findIndex((o) => o.toLowerCase() === t.toLowerCase()) === i)
  const tema = distintos[0] ?? REVISAR_CUESTIONARIO.tipoPrincipalGenerico
  // EQB1.3 · Con varios temas se dice cuántos más: «Causas y 2 temas más», para que dos tareas no se confundan.
  const mas = distintos.length - 1
  const resto = ` · ${tema}${mas > 0 ? ` ${MIS_TAREAS.masTemas(mas)}` : ''} · ${dia}`
  // LS273b: el servidor acepta títulos de hasta 120; lo que se arma solo nunca nace más largo (se recorta la materia,
  // y se deja lugar para el « (n)» de repetido).
  return repetido(`${materia.slice(0, Math.max(0, TOPES_DOCENTE.titulo - 10 - resto.length)).trim()}${resto}`, existentes)
}

/** Si ya hay una tarea con ese nombre, suma « (2)», « (3)»… */
function repetido(base: string, existentes: readonly string[]): string {
  const tomados = new Set(existentes.map((t) => t.trim().toLowerCase()))
  if (!tomados.has(base.toLowerCase())) return base
  for (let n = 2; ; n++) {
    const candidato = `${base} (${n})`
    if (!tomados.has(candidato.toLowerCase())) return candidato
  }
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
