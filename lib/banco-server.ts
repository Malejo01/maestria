import { sql } from '@/lib/db'
import { leerGuardadas, materiasConGuardadas } from '@/lib/banco-guardadas-server'
import { opcionesDeMaterias } from '@/lib/etiqueta-materia'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { armarBanco, facetasDelBanco, LEER_DEL_BANCO, marcasPorHuella, unidadesDelPrograma, type ReporteDeLaPregunta, type FilaDelBanco, type FiltrosDelBanco, type PreguntaDelBanco, type UnidadesPorMateria } from '@/lib/banco'

/**
 * Ronda W · W1 — El banco de preguntas del docente, leído de sus cuestionarios
 * (`teacher_quizzes.questions`) con los pulgares de O8. Sin migración: si un
 * día hace falta un índice para que sea rápido, se agrega aparte. Las
 * materias de ejemplo (V2) no entran.
 *
 * L69-6 · De las tareas no se lee todo: con `claves`, justo esas preguntas; si no, las `leer` más nuevas (de la materia
 * pedida, si hay una) y `hayMas` dice que quedan más viejas. Las guardadas, con el mismo criterio.
 */
export async function leerBanco(docenteId: string, filtros: FiltrosDelBanco = {}, limite: number = LEER_DEL_BANCO, leer: number = LEER_DEL_BANCO) {
  const claves = filtros.claves
  const materiaId = filtros.materiaId ?? null
  const dePartes = (claves ?? []).map((c) => /^(\d+):(\d+)$/.exec(c)).filter((m) => m !== null)
  const deGuardadas = (claves ?? []).flatMap((c) => (/^g:\d+$/.test(c) ? [Number(c.slice(2))] : []))
  const conGuardadas = !claves || deGuardadas.length > 0
  const [leidas, programas, guardadasLeidas, reportes, conTareas, conGuardadasDe] = await Promise.all([
    claves
      ? dePartes.length === 0
        ? Promise.resolve([] as Record<string, unknown>[])
        : (sql`
      SELECT q.id AS quiz_id, (e.indice - 1)::int AS indice, q.title, q.teacher_program_id, q.subject_name, q.created_at, e.pregunta,
             (SELECT v.valor FROM pregunta_valoraciones v
               WHERE v.docente_id = ${docenteId} AND v.teacher_quiz_id = q.id AND v.indice = e.indice - 1 LIMIT 1) AS valor
      FROM teacher_quizzes q
      LEFT JOIN teacher_programs p ON p.id = q.teacher_program_id
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END)
        WITH ORDINALITY AS e(pregunta, indice)
      WHERE q.user_id = ${docenteId}
        AND (q.id, (e.indice - 1)::int) IN (
          SELECT * FROM unnest(${dePartes.map((m) => Number(m[1]))}::int[], ${dePartes.map((m) => Number(m[2]))}::int[]))
        AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
        AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<Record<string, unknown>[]>)
      : (sql`
      SELECT q.id AS quiz_id, (e.indice - 1)::int AS indice, q.title, q.teacher_program_id, q.subject_name, q.created_at, e.pregunta,
             (SELECT v.valor FROM pregunta_valoraciones v
               WHERE v.docente_id = ${docenteId} AND v.teacher_quiz_id = q.id AND v.indice = e.indice - 1 LIMIT 1) AS valor
      FROM teacher_quizzes q
      LEFT JOIN teacher_programs p ON p.id = q.teacher_program_id
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END)
        WITH ORDINALITY AS e(pregunta, indice)
      WHERE q.user_id = ${docenteId}
        AND (${materiaId}::int IS NULL OR q.teacher_program_id = ${materiaId})
        AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
        AND COALESCE((to_jsonb(p) ->> 'ejemplo')::boolean, false) = false
      ORDER BY q.created_at DESC, q.id DESC, e.indice
      LIMIT ${leer + 1}
    ` as unknown as Promise<Record<string, unknown>[]>),
    sql`
      SELECT id, subject_name, nivel, grado, units FROM teacher_programs
      WHERE user_id = ${docenteId} AND COALESCE((to_jsonb(teacher_programs) ->> 'ejemplo')::boolean, false) = false
    ` as unknown as Promise<{ id: number; subject_name: string; nivel?: string | null; grado?: string | null; units: unknown }[]>,
    // AP3: las guardadas se suman; sin la 061 es [] y el banco queda como antes.
    conGuardadas ? leerGuardadas(docenteId, claves ? { ids: deGuardadas } : { cuantas: leer + 1, materiaId }).catch(() => []) : Promise.resolve([]),
    // CR4: las marcas son accesorias; si esta lectura falla, el Banco sale igual y sin marcas (y el error queda registrado).
    // Con `claves` (Armar) las marcas no se muestran: no se leen.
    claves
      ? Promise.resolve([] as ReporteDeLaPregunta[])
      : leerReportadas(docenteId).catch((error) => {
          captureRouteFailure(error, { endpoint: 'lib/banco-server', operation: 'leerReportadas' })
          return [] as ReporteDeLaPregunta[]
        }),
    // L69-6: las materias que tienen preguntas, para el selector: la lectura de arriba ya no las recorre todas. Solo ids.
    claves
      ? Promise.resolve([] as { id: number }[])
      : (sql`
      SELECT DISTINCT teacher_program_id AS id FROM teacher_quizzes
      WHERE user_id = ${docenteId} AND teacher_program_id IS NOT NULL AND COALESCE((to_jsonb(teacher_quizzes) ->> 'borrador')::boolean, false) = false
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(questions) = 'array' THEN questions ELSE '[]'::jsonb END) AS e(p)
          WHERE jsonb_typeof(p -> 'question') = 'string' AND jsonb_typeof(p -> 'type') = 'string')
    ` as unknown as Promise<{ id: number }[]>),
    claves ? Promise.resolve([] as number[]) : materiasConGuardadas(docenteId).catch(() => []),
  ])
  const hayMas = !claves && (leidas.length > leer || guardadasLeidas.length > leer)
  const filas = claves ? leidas : leidas.slice(0, leer)
  // BD7: con la etiqueta que distingue dos materias del mismo nombre.
  const nombreDe = new Map(opcionesDeMaterias(programas).map((m) => [m.id, m.nombre]))
  // L69-6e: pedida por su clave (la docente la eligió a mano), la guardada sin materia toma la pedida: por claves no se leen
  // las copias de las que la heredaría, y el filtro por materia la descartaría.
  const guardadas = claves
    ? guardadasLeidas.map((g) => (g.materiaId === null && materiaId !== null ? { ...g, materiaId, materia: nombreDe.get(materiaId) ?? g.materia } : g))
    : guardadasLeidas.slice(0, leer)
  const unidades: UnidadesPorMateria = new Map(programas.map((p) => [Number(p.id), unidadesDelPrograma(p.units)]))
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
  // L69-6c: si no se leyó todo (materia o tope), la pregunta reportada de una guardada puede haber quedado afuera: se leen
  // aparte solo las reportadas.
  const faltanTareas = materiaId !== null || leidas.length > filas.length
  const delasReportadas = faltanTareas && reportes.length > 0 && guardadas.length > 0 ? await leerLasReportadas(docenteId, reportes) : null
  const marcas = marcasPorHuella(delasReportadas ?? crudas, reportes)
  // L69-6d: con la misma condición, la valoración que heredan las guardadas sale de todas las copias valoradas.
  const valoradas = !claves && faltanTareas && guardadas.length > 0 ? await leerLasValoradas(docenteId) : null
  crudas.push(...guardadas)
  const todo = armarBanco(crudas, unidades)
  const filtrado = armarBanco(crudas, unidades, filtros, marcas, valoradas ?? undefined)
  const facetas = facetasDelBanco(todo, { materiaId: filtros.materiaId, unidad: filtros.unidad })
  for (const id of [...conTareas.map((c) => Number(c.id)), ...conGuardadasDe]) {
    const nombre = nombreDe.get(id)
    if (nombre !== undefined && !facetas.materias.some((m) => m.id === id)) facetas.materias.push({ id, nombre })
  }
  // L69-6c: por nombre, así el selector no cambia de orden al filtrar (lo leído cambia; las materias, no).
  facetas.materias = facetas.materias
    .map((m) => ({ id: m.id, nombre: nombreDe.get(m.id) ?? m.nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.id - b.id)
  return { preguntas: filtrado.slice(0, limite) as PreguntaDelBanco[], total: filtrado.length, facetas, hayMas }
}

/**
 * L69-6c · Las preguntas de tareas que tienen un reporte abierto, solo con lo que compara `claveDeMarca` (sin explicación).
 * Mismo orden y mismos filtros que la lectura del banco. Las marcas son accesorias: si falla, null y se sigue con lo leído.
 */
async function leerLasReportadas(docenteId: string, reportes: readonly ReporteDeLaPregunta[]): Promise<FilaDelBanco[] | null> {
  try {
    const filas = (await sql`
      SELECT q.id AS quiz_id, (e.indice - 1)::int AS indice,
             jsonb_build_object('id', e.p -> 'id', 'type', e.p -> 'type', 'question', e.p -> 'question', 'plantilla', e.p -> 'plantilla',
               'text', e.p -> 'text', 'pairs', e.p -> 'pairs', 'items', e.p -> 'items', 'options', e.p -> 'options',
               'correctAnswer', e.p -> 'correctAnswer', 'correctAnswers', e.p -> 'correctAnswers') AS pregunta
      FROM teacher_quizzes q
      LEFT JOIN teacher_programs m ON m.id = q.teacher_program_id
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END)
        WITH ORDINALITY AS e(p, indice)
      WHERE q.user_id = ${docenteId}
        AND EXISTS (
          SELECT 1 FROM unnest(${reportes.map((r) => r.quizId)}::int[], ${reportes.map((r) => r.indice)}::int[], ${reportes.map((r) => r.preguntaId)}::text[])
            AS r(quiz_id, indice, pregunta_id)
          WHERE r.quiz_id = q.id AND (r.indice = e.indice - 1 OR r.pregunta_id = e.p ->> 'id'))
        AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
        AND COALESCE((to_jsonb(m) ->> 'ejemplo')::boolean, false) = false
      ORDER BY q.created_at DESC, q.id DESC, e.indice
    `) as { quiz_id: number; indice: number; pregunta: Record<string, unknown> }[]
    return filas.map((f) => ({ quizId: Number(f.quiz_id), indice: Number(f.indice), titulo: '', materiaId: null, materia: '', creadoEl: '', pregunta: f.pregunta, valor: null }))
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/banco-server', operation: 'leerLasReportadas' })
    return null
  }
}

/**
 * L69-6d · Las preguntas de tareas que la docente valoró, solo con lo que compara la huella y el valor. Mismos filtros y orden
 * que la lectura del banco. Accesoria: si falla, null y se hereda de lo leído.
 */
async function leerLasValoradas(docenteId: string): Promise<FilaDelBanco[] | null> {
  try {
    const filas = (await sql`
      SELECT q.id AS quiz_id, v.indice, q.created_at, v.valor,
             jsonb_build_object('question', x.p -> 'question', 'plantilla', x.p -> 'plantilla', 'text', x.p -> 'text',
               'pairs', x.p -> 'pairs', 'items', x.p -> 'items') AS pregunta
      FROM pregunta_valoraciones v
      JOIN teacher_quizzes q ON q.id = v.teacher_quiz_id AND q.user_id = ${docenteId}
      LEFT JOIN teacher_programs m ON m.id = q.teacher_program_id
      CROSS JOIN LATERAL (SELECT CASE WHEN jsonb_typeof(q.questions) = 'array' AND v.indice >= 0 THEN q.questions -> v.indice END AS p) x
      WHERE v.docente_id = ${docenteId}
        AND COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false
        AND COALESCE((to_jsonb(m) ->> 'ejemplo')::boolean, false) = false
      ORDER BY q.created_at DESC, q.id DESC, v.indice
    `) as { quiz_id: number; indice: number; created_at: string; valor: number; pregunta: Record<string, unknown> }[]
    return filas.map((f) => ({
      quizId: Number(f.quiz_id), indice: Number(f.indice), titulo: '', materiaId: null, materia: '',
      creadoEl: new Date(f.created_at).toISOString(), pregunta: f.pregunta, valor: Number(f.valor),
    }))
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/banco-server', operation: 'leerLasValoradas' })
    return null
  }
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
