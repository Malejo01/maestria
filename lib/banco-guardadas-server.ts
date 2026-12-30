import { sql } from '@/lib/db'
import { huellaDePregunta } from '@/lib/banco-huella'
import { aplicarEdicion, MAX_GUARDADAS, type CambiosDeLaGuardada } from '@/lib/banco-guardadas'
import type { FilaDelBanco } from '@/lib/banco'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * AP3 · «Guardar en mi banco», la parte que toca la base (tabla de la 061).
 *
 * LA VÁLVULA: sin la 061 (`tieneLa061()` en falso) el botón no aparece, el
 * banco no lee guardadas y todo anda como antes. Nada de acá escribe en
 * `teacher_quizzes`: editar o borrar una guardada nunca toca una tarea.
 */
let confirmada = false
let sinTablaDesde = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000

export async function tieneLa061(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`SELECT to_regclass('banco_guardadas') AS tabla`) as { tabla: string | null }[]
    confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined
    sinTablaDesde = confirmada ? 0 : ahora
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa061', error)
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa061(): void {
  confirmada = false
  sinTablaDesde = 0
}

/**
 * Las guardadas del docente, con la forma de las filas del banco (sin tareas de por medio). L69-6: las `cuantas` más nuevas,
 * de la materia pedida (más las que no tienen: la heredan de una tarea), o justo las de `ids`.
 */
export async function leerGuardadas(docenteId: string, { cuantas = MAX_GUARDADAS, materiaId = null, ids = null }: { cuantas?: number; materiaId?: number | null; ids?: number[] | null } = {}): Promise<FilaDelBanco[]> {
  if (!(await tieneLa061())) return []
  const filas = (await sql`
    SELECT id, pregunta, materia_id, materia, creada_el
    FROM banco_guardadas WHERE teacher_id = ${docenteId}
      AND (${materiaId}::int IS NULL OR materia_id IS NULL OR materia_id = ${materiaId})
      AND (${ids}::int[] IS NULL OR id = ANY(${ids}::int[]))
    ORDER BY creada_el DESC, id DESC LIMIT ${cuantas}
  `) as { id: number; pregunta: Record<string, unknown>; materia_id: number | null; materia: string; creada_el: string }[]
  return filas.map((f) => ({
    quizId: 0,
    indice: 0,
    titulo: '',
    materiaId: f.materia_id === null ? null : Number(f.materia_id),
    materia: f.materia,
    creadoEl: new Date(f.creada_el).toISOString(),
    pregunta: f.pregunta,
    valor: null,
    guardadaId: Number(f.id),
  }))
}

/** L69-6 · Las materias que tienen guardadas, para el selector. Solo ids. */
export async function materiasConGuardadas(docenteId: string): Promise<number[]> {
  if (!(await tieneLa061())) return []
  const filas = (await sql`
    SELECT DISTINCT materia_id AS id FROM banco_guardadas
    WHERE teacher_id = ${docenteId} AND materia_id IS NOT NULL
      AND jsonb_typeof(pregunta -> 'question') = 'string' AND jsonb_typeof(pregunta -> 'type') = 'string'
  `) as { id: number }[]
  return filas.map((f) => Number(f.id))
}

/** De dónde sale la materia de lo que se guarda: una tarea propia o una materia propia. Siempre validado contra el docente. */
export interface MateriaResuelta {
  materiaId: number | null
  materia: string
  quizId: number | null
}

export async function materiaDe(docenteId: string, ref: { quizId?: number | null; materiaId?: number | null }): Promise<MateriaResuelta> {
  if (ref.quizId) {
    const [q] = (await sql`
      SELECT id, teacher_program_id, subject_name FROM teacher_quizzes WHERE id = ${ref.quizId} AND user_id = ${docenteId} LIMIT 1
    `) as { id: number; teacher_program_id: number | null; subject_name: string | null }[]
    if (q) return { materiaId: q.teacher_program_id === null ? null : Number(q.teacher_program_id), materia: q.subject_name ?? '', quizId: Number(q.id) }
  }
  if (ref.materiaId) {
    const [p] = (await sql`
      SELECT id, subject_name FROM teacher_programs WHERE id = ${ref.materiaId} AND user_id = ${docenteId} LIMIT 1
    `) as { id: number; subject_name: string }[]
    if (p) return { materiaId: Number(p.id), materia: p.subject_name, quizId: null }
  }
  return { materiaId: null, materia: '', quizId: null }
}

export type ResultadoDeGuardar = { ok: true; id: number; yaEstaba: boolean } | { ok: false; motivo: 'tope' }

/** Guarda una copia de la pregunta. Idempotente: la misma pregunta (misma huella) no se duplica. `pregunta` ya viene validada. */
export async function guardarEnElBanco(docenteId: string, pregunta: Record<string, unknown>, ref: { quizId?: number | null; materiaId?: number | null; /** Si quien llama ya la resolvió (una vez para muchas preguntas), no se vuelve a buscar. */ resuelta?: MateriaResuelta }): Promise<ResultadoDeGuardar> {
  const huella = huellaDePregunta(pregunta)
  const [existente] = (await sql`SELECT id FROM banco_guardadas WHERE teacher_id = ${docenteId} AND huella = ${huella} LIMIT 1`) as { id: number }[]
  if (existente) return { ok: true, id: Number(existente.id), yaEstaba: true }
  const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM banco_guardadas WHERE teacher_id = ${docenteId}`) as { n: number }[]
  if (Number(n) >= MAX_GUARDADAS) return { ok: false, motivo: 'tope' }
  const m = ref.resuelta ?? (await materiaDe(docenteId, ref))
  const tema = typeof pregunta.topicName === 'string' ? pregunta.topicName : ''
  const [fila] = (await sql`
    INSERT INTO banco_guardadas (teacher_id, huella, pregunta, tipo, materia_id, materia, tema, origen_quiz_id)
    VALUES (${docenteId}, ${huella}, ${JSON.stringify(pregunta)}::jsonb, ${String(pregunta.type)}, ${m.materiaId}, ${m.materia}, ${tema}, ${m.quizId})
    ON CONFLICT (teacher_id, huella) DO UPDATE SET actualizada_el = banco_guardadas.actualizada_el
    RETURNING id, (xmax = 0) AS nueva
  `) as { id: number; nueva: boolean }[]
  return { ok: true, id: Number(fila.id), yaEstaba: !fila.nueva }
}

export type ResultadoDeEditar = { ok: true; pregunta: Record<string, unknown> } | { ok: false; motivo: 'no_existe' | 'invalida' | 'repetida' }

/** Edita SÓLO la copia guardada. Las tareas que usaron la pregunta no se tocan. */
export async function editarGuardada(docenteId: string, id: number, cambios: CambiosDeLaGuardada): Promise<ResultadoDeEditar> {
  const [fila] = (await sql`SELECT pregunta FROM banco_guardadas WHERE id = ${id} AND teacher_id = ${docenteId} LIMIT 1`) as { pregunta: Record<string, unknown> }[]
  if (!fila) return { ok: false, motivo: 'no_existe' }
  const nueva = aplicarEdicion(fila.pregunta, cambios)
  if (!nueva) return { ok: false, motivo: 'invalida' }
  const huella = huellaDePregunta(nueva)
  const [otra] = (await sql`SELECT id FROM banco_guardadas WHERE teacher_id = ${docenteId} AND huella = ${huella} AND id <> ${id} LIMIT 1`) as { id: number }[]
  if (otra) return { ok: false, motivo: 'repetida' }
  const tema = typeof nueva.topicName === 'string' ? nueva.topicName : ''
  try {
    await sql`
      UPDATE banco_guardadas SET pregunta = ${JSON.stringify(nueva)}::jsonb, huella = ${huella}, tipo = ${String(nueva.type)}, tema = ${tema}, actualizada_el = NOW()
      WHERE id = ${id} AND teacher_id = ${docenteId}
    `
  } catch (e) {
    // Otra edición u otro guardado ganó la huella entre la consulta y el UPDATE (UNIQUE).
    if ((e as { code?: string })?.code === '23505') return { ok: false, motivo: 'repetida' }
    throw e
  }
  return { ok: true, pregunta: nueva }
}

export async function borrarGuardada(docenteId: string, id: number): Promise<boolean> {
  const filas = (await sql`DELETE FROM banco_guardadas WHERE id = ${id} AND teacher_id = ${docenteId} RETURNING id`) as { id: number }[]
  return filas.length > 0
}
