/**
 * L11-1 · La parte con base del banco del programa en Armar. Solo lee.
 */
import { sql } from '@/lib/db'
import type { PreguntaDelBanco, PreviaConContenido } from '@/lib/programas-compartidos-banco-elegir'
import { contenidoParaComparar } from '@/lib/question-dedup'
import { normalizeUnits } from '@/lib/teacher-programs'
import type { ProgramUnit } from '@/lib/types'
import { avisarFalloDeValvula, esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/** Cuántas tareas de la materia se miran para no repetir. */
export const TAREAS_QUE_NO_SE_REPITEN = 20
/** Y cuántos enunciados de ellas, los de las más nuevas primero. */
export const MAXIMO_DE_ENUNCIADOS_DE_SUS_TAREAS = 200

export interface ProgramaDeLaMateria {
  programaId: number
  /** Las unidades de la materia de la docente: de ahí salen los temas. */
  unidades: ProgramUnit[]
  area: string | null
}

/**
 * El programa compartido del que puede sacar preguntas esa materia, o null. Todas las condiciones van en una consulta: la materia es
 * suya, no es personal y está activa; el programa está publicado y es de un instituto con el portal activo; y ella sigue en ese
 * instituto. Si falla (o falta una migración) también es null. Nunca lanza.
 */
export async function programaDeLaMateriaDeLaDocente(docenteId: string, materiaId: number): Promise<ProgramaDeLaMateria | null> {
  try {
    const filas = (await sql`
      SELECT pc.id AS programa_id, t.units, t.pedagogy_profile
      FROM teacher_programs t
      JOIN programas_compartidos pc ON pc.id = t.programa_compartido_id
      JOIN instituciones i ON i.id = pc.institucion_id
      JOIN miembros_institucion m ON m.institucion_id = i.id AND m.user_id = t.user_id
      WHERE t.id = ${materiaId} AND t.user_id = ${docenteId} AND t.personal = FALSE AND t.status = 'active'
        AND pc.estado = 'publicado' AND i.portal_activo = TRUE
    `) as { programa_id: number; units: unknown; pedagogy_profile: unknown }[]
    const f = filas[0]
    if (!f) return null
    const area = ((f.pedagogy_profile ?? {}) as { area?: unknown }).area
    return { programaId: Number(f.programa_id), unidades: normalizeUnits(f.units), area: typeof area === 'string' ? area : null }
  } catch (error) {
    if (!esFaltaDeMigracion(error)) avisarFalloDeValvula('programaDeLaMateriaDeLaDocente', error)
    return null
  }
}

/** Lo que ya puso en las últimas tareas de la materia, para no repetirlo. Lanza si la lectura falla. */
export async function enunciadosDeSusTareas(docenteId: string, materiaId: number): Promise<PreviaConContenido[]> {
  const filas = (await sql`
    SELECT questions
    FROM teacher_quizzes
    WHERE user_id = ${docenteId} AND teacher_program_id = ${materiaId}
    ORDER BY created_at DESC, id DESC
    LIMIT ${TAREAS_QUE_NO_SE_REPITEN}
  `) as { questions: unknown }[]
  return filas
    .flatMap((f) => (Array.isArray(f.questions) ? (f.questions as Record<string, unknown>[]) : []))
    .map((q) => ({
      question: contenidoParaComparar(q ?? {}),
      ...(Array.isArray(q?.options) ? { options: q.options } : {}),
      ...(typeof q?.explanation === 'string' ? { explanation: q.explanation } : {}),
    }))
    .filter((q) => q.question)
    .slice(0, MAXIMO_DE_ENUNCIADOS_DE_SUS_TAREAS)
}

/**
 * Las activas del programa en esos temas. No usa `preguntasDelTema` porque esa convierte un fallo en «no hay ninguna» y acá la
 * docente tiene que saber que no se pudo leer: ésta lanza. La aptitud la vuelve a mirar la elección.
 */
export async function stockParaArmar(programaId: number, temaClaves: string[]): Promise<PreguntaDelBanco[]> {
  if (temaClaves.length === 0) return []
  const filas = (await sql`
    SELECT id, tema_clave, tipo, pregunta, firma_numerica
    FROM banco_programa_preguntas
    WHERE programa_id = ${programaId} AND tema_clave = ANY(${temaClaves}::text[]) AND estado = 'activa'
    ORDER BY id
  `) as { id: number; tema_clave: string; tipo: string; pregunta: Record<string, unknown>; firma_numerica: string | null }[]
  return filas.map((f) => ({ id: Number(f.id), temaClave: f.tema_clave, tipo: f.tipo, pregunta: f.pregunta, firmaNumerica: f.firma_numerica }))
}
