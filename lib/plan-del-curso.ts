import { pilotoVigente } from '@/lib/autodidacta'

/**
 * L40-c (H4) · Las docentes de un curso del instituto no pagan aparte durante el piloto (`MAESTRIA_PILOTO_GRATIS_HASTA`, ese día
 * inclusive, hora argentina; sin la variable o ilegible, el piloto sigue). «Del curso del instituto» es la materia de la docente
 * copiada del programa de un curso suyo abierto, sus grupos y lo que se arma en ellos. Lo demás cuenta para su plan como siempre.
 */
export function cuentaParaElPlanDeLaDocente(
  curso: { delInstituto: boolean },
  env: Record<string, string | undefined> = process.env,
  hoy: Date = new Date(),
): boolean {
  return !(curso.delInstituto && pilotoVigente(env, hoy))
}

/** De qué habla un pedido de la docente. Con varias pistas alcanza con que una sea del curso. */
export interface CursoDelPedido {
  materiaId?: number | null
  grupoId?: number | null
  cuestionarioId?: number | null
  /** Un alumno o una invitación: es del curso solo si TODOS sus grupos con la docente lo son. */
  alumnoId?: string | null
  invitacionId?: number | null
}

/** La materia de la docente tal como está guardada. */
export interface ProgramaDelCurso {
  subject_name: string | null
  units: unknown
  nivel: string | null
  grado: string | null
  pedagogy_profile: Record<string, unknown> | null
}

/** Lo que de `QuizRequestParams` se reescribe (sin importarlo: este módulo es puro). */
export interface PedidoAcotable {
  subject: string
  subjectUnits: unknown[]
  topics: { id: string; name: string }[]
  mode: string
  difficulty: string
  previousQuestions: { question?: string }[]
  pedagogyContext?: string
  nivel?: string
  grado?: string
  carrera: string
  rejectionNote?: string
}

/** Cuántas preguntas previas (y de cuántos caracteres) pasan: es el único texto del pedido que sigue llegando al modelo. */
export const PREVIAS_DEL_CURSO = { cantidad: 10, largo: 120 } as const

const DIFICULTADES = ['basico', 'intermedio', 'avanzado']
const MODOS = ['teorico', 'practico', 'mixto']
const cadena = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/**
 * El pedido con la materia, las unidades y los temas del programa guardado. Los temas se buscan por id o por nombre; si alguno no
 * está (o no pide ninguno), null. Todo texto libre del cliente se descarta.
 */
export function acotarAlProgramaDelCurso<T extends PedidoAcotable>(params: T, programa: ProgramaDelCurso): T | null {
  const materia = cadena(programa.subject_name)
  const unidades = (Array.isArray(programa.units) ? programa.units : []) as { id?: unknown; title?: unknown; topics?: { id?: unknown; name?: unknown }[] }[]
  const delPrograma = unidades.flatMap((u) => u?.topics ?? []).map((t) => ({ id: cadena(t?.id), name: cadena(t?.name) }))
  const temas: { id: string; name: string }[] = []
  for (const pedido of params.topics) {
    const id = cadena(pedido?.id)
    const nombre = cadena(pedido?.name)
    const tema = delPrograma.find((t) => (id && t.id === id) || (nombre && t.name === nombre))
    if (!tema) return null
    temas.push(tema)
  }
  if (!materia || temas.length === 0) return null
  return {
    ...params,
    subject: materia,
    subjectUnits: unidades,
    topics: temas,
    mode: MODOS.includes(params.mode) ? params.mode : 'practico',
    difficulty: DIFICULTADES.includes(params.difficulty) ? params.difficulty : 'intermedio',
    nivel: cadena(programa.nivel) || undefined,
    grado: cadena(programa.grado) || undefined,
    carrera: cadena(programa.pedagogy_profile?.degree),
    pedagogyContext: undefined,
    rejectionNote: undefined,
    previousQuestions: params.previousQuestions.slice(0, PREVIAS_DEL_CURSO.cantidad).map((q) => ({ question: cadena(q?.question).slice(0, PREVIAS_DEL_CURSO.largo) })),
  }
}
