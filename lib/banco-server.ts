import { sql } from '@/lib/db'
import { leerGuardadas } from '@/lib/banco-guardadas-server'
import { opcionesDeMaterias } from '@/lib/etiqueta-materia'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { armarBanco, facetasDelBanco, marcasPorHuella, unidadesDelPrograma, type ReporteDeLaPregunta, type FilaDelBanco, type FiltrosDelBanco, type PreguntaDelBanco, type UnidadesPorMateria } from '@/lib/banco'

/**
 * Ronda W · W1 — El banco de preguntas del docente, leído de sus cuestionarios
 * (`teacher_quizzes.questions`) con los pulgares de O8. Sin migración: si un
 * día hace falta un índice para que sea rápido, se agrega aparte. Las
 * materias de ejemplo (V2) no entran.
 */
export async function leerBanco(docenteId: string, filtros: FiltrosDelBanco = {}, limite = 300) {
  const [filas, programas, guardadas, reportes] = await Promise.all([
    sql`
      SELECT q.id AS quiz_id, (e.indice - 1)::int AS indice, q.title, q.teacher_program_id, q.subject_name, q.created_at, e.pregunta,
             (SELECT v.valor FROM pregunta_valoraciones v
               WHERE v.docente_id = ${docenteId} AND v.teacher_quiz_id = q.id AND v.indice = e.indice - 1 LIMIT 1) AS valor
      FROM teacher_quizzes q
      LEFT JOIN teacher_programs p ON p.id = q.teacher_program_id
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END)
        WITH ORDINALITY AS e(pregunta, indice)
      WHERE q.user_id = ${docenteId}
        AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
        AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false
      ORDER BY q.created_at DESC
      LIMIT 3000
    ` as unknown as Promise<Record<string, unknown>[]>,
    sql`
      SELECT id, subject_name, nivel, grado, units FROM teacher_programs
      WHERE user_id = ${docenteId} AND COALESCE((to_jsonb(teacher_programs) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<{ id: number; subject_name: string; nivel?: string | null; grado?: string | null; units: unknown }[]>,
    // AP3: las guardadas se suman; sin la 061 es [] y el banco queda como antes.
    leerGuardadas(docenteId).catch(() => []),
    // CR4: las marcas son accesorias; si esta lectura falla, el Banco sale igual y sin marcas (y el error queda registrado).
    leerReportadas(docenteId).catch((error) => {
      captureRouteFailure(error, { endpoint: 'lib/banco-server', operation: 'leerReportadas' })
      return [] as ReporteDeLaPregunta[]
    }),
  ])
  const unidades: UnidadesPorMateria = new Map(programas.map((p) => [Number(p.id), unidadesDelPrograma(p.units)]))
  // BD7: con la etiqueta que distingue dos materias del mismo nombre.
  const nombreDe = new Map(opcionesDeMaterias(programas).map((m) => [m.id, m.nombre]))
  const crudas: FilaDelBanco[] = filas.map((f) => ({
    quizId: Number(f.quiz_id),
    indice: Number(f.indice),
    titulo: String(f.title ?? ''),
    materiaId: f.teacher_program_id === null ? null : Number(f.teacher_program_id),
    materia: nombreDe.get(Number(f.teacher_program_id)) ?? String(f.subject_name ?? ''),
    creadoEl: new Date(f.created_at as string).toISOString(),
    pregunta: (f.pregunta ?? {}) as Record<string, unknown>,
    valor: f.valor === null || f.valor === undefined ? null : Number(f.valor),
  }))
  // CU2: las marcas se calculan sobre las filas de tareas, antes de deduplicar y filtrar, y van por huella: así la guardada
  // sin editar (que gana al deduplicar) y la tarea más nueva heredan los reportes de la copia descartada.
  const marcas = marcasPorHuella(crudas, reportes)
  crudas.push(...guardadas)
  const todo = armarBanco(crudas, unidades)
  const filtrado = armarBanco(crudas, unidades, filtros, marcas)
  return { preguntas: filtrado.slice(0, limite) as PreguntaDelBanco[], total: filtrado.length, facetas: facetasDelBanco(todo, { materiaId: filtros.materiaId, unidad: filtros.unidad }) }
}

/**
 * L63 · Cuántas preguntas hay para una materia, sin traerlas: solo sirve para saber si el banco está vacío (no deduplica como
 * `leerBanco`, así que puede contar de más). Primero las de las tareas; las guardadas solo si no hay ninguna.
 */
export async function contarEnElBanco(docenteId: string, materiaId: number): Promise<number> {
  const [deTareas] = (await sql`
    SELECT COALESCE(SUM(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN jsonb_array_length(q.questions) ELSE 0 END), 0)::int AS n
    FROM teacher_quizzes q
    LEFT JOIN teacher_programs p ON p.id = q.teacher_program_id
    WHERE q.user_id = ${docenteId} AND q.teacher_program_id = ${materiaId}
      AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
      AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false
  `) as { n: number }[]
  if (Number(deTareas?.n ?? 0) > 0) return Number(deTareas.n)
  try {
    const [guardadas] = (await sql`SELECT COUNT(*)::int AS n FROM banco_guardadas WHERE teacher_id = ${docenteId} AND materia_id = ${materiaId}`) as { n: number }[]
    return Number(guardadas?.n ?? 0)
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 0
    throw error
  }
}

/**
 * CR4 · Los reportes abiertos de los alumnos sobre preguntas de los cuestionarios de la docente, contados por pregunta.
 * «Abierto» es una lista explícita de estados, no un NOT IN: un estado nuevo que alguien agregue no cuenta como abierto sin decidirlo.
 * 'revisado' es el nombre que la 019 le dio a lo que hoy es 'visto' (lib/reportes.ts, estadoDeReporte y valoresDeEstado): sin la 029
 * ese reporte sigue guardado como 'revisado' y sigue abierto, así que va en la lista. Abiertos: nuevo, visto (y su legado revisado).
 * El dueño va en el JOIN. No lee quién reportó ni el texto. Sin la migración 029 (o la 019): [] y el Banco como antes.
 */
async function leerReportadas(docenteId: string): Promise<ReporteDeLaPregunta[]> {
  try {
    const filas = (await sql`
      SELECT f.teacher_quiz_id, f.question_index, f.question_id, COUNT(*)::int AS veces, MAX(f.created_at) AS ultimo
      FROM feedback_reports f
      JOIN teacher_quizzes q ON q.id = f.teacher_quiz_id AND q.user_id = ${docenteId}
      WHERE f.status IN ('nuevo', 'visto', 'revisado') AND f.question_index IS NOT NULL
      GROUP BY 1, 2, 3
    `) as unknown as Record<string, unknown>[]
    return filas.map((f) => ({
      quizId: Number(f.teacher_quiz_id),
      indice: f.question_index === null || f.question_index === undefined ? null : Number(f.question_index),
      preguntaId: typeof f.question_id === 'string' && f.question_id ? f.question_id : null,
      veces: Number(f.veces),
      ultimoEl: new Date(f.ultimo as string).toISOString(),
    }))
  } catch (error) {
    if (esFaltaDeMigracion(error)) return []
    throw error
  }
}
