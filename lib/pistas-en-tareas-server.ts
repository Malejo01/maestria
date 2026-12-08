import { sql } from '@/lib/db'

/**
 * AS3 · «Pedir una pista» en las tareas, parte que toca la base (migración 063).
 *
 * LA VÁLVULA: sin la 063 (`tieneLa063()` en falso) en las tareas no hay pista
 * (ni botón ni ruta) y el seguimiento en vivo no marca nada: todo anda como antes.
 */

let confirmada = false
let sinTablaDesde = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000

/** Si la 063 corrió. Recuerda el sí para siempre y el no unos 5 minutos; si la consulta falla, es «no». */
export async function tieneLa063(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`SELECT to_regclass('pistas_en_tareas') AS tabla`) as { tabla: string | null }[]
    confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined
    sinTablaDesde = confirmada ? 0 : ahora
    return confirmada
  } catch {
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa063(): void {
  confirmada = false
  sinTablaDesde = 0
}

export interface PistaPedida {
  userId: string
  assignmentId: number
  /** `intentos guardados + 1`, igual que en la 060. */
  intentoClave: number
  questionId: string
}

/**
 * Anota la pista ANTES de pensarla. `true` si es la primera de esa pregunta en
 * ese intento; `false` si ya había una (la clave primaria lo garantiza, aunque
 * lleguen dos pedidos a la vez).
 */
export async function registrarPista(p: PistaPedida): Promise<boolean> {
  const filas = (await sql`
    INSERT INTO pistas_en_tareas (user_id, assignment_id, intento_clave, question_id)
    VALUES (${p.userId}, ${p.assignmentId}, ${p.intentoClave}, ${p.questionId})
    ON CONFLICT (user_id, assignment_id, intento_clave, question_id) DO NOTHING
    RETURNING question_id
  `) as unknown[]
  return filas.length > 0
}

/** Si la pista no llegó a pensarse (IA caída, tope diario), se devuelve el cupo. */
export async function liberarPista(p: PistaPedida): Promise<void> {
  await sql`
    DELETE FROM pistas_en_tareas
    WHERE user_id = ${p.userId} AND assignment_id = ${p.assignmentId}
      AND intento_clave = ${p.intentoClave} AND question_id = ${p.questionId}
  `
}

/** Las pistas pedidas en una tarea, de todos sus alumnos (para el seguimiento en vivo). Sin la 063, `[]`. */
export async function pistasDeLaTarea(assignmentId: number): Promise<{ userId: string; questionId: string; intentoClave: number }[]> {
  if (!(await tieneLa063())) return []
  const filas = (await sql`
    SELECT user_id, question_id, intento_clave
    FROM pistas_en_tareas
    WHERE assignment_id = ${assignmentId}
  `) as { user_id: string; question_id: string; intento_clave: number }[]
  return filas.map((f) => ({ userId: f.user_id, questionId: f.question_id, intentoClave: Number(f.intento_clave) }))
}

export interface PistasDeUnaTarea {
  assignmentId: number
  titulo: string
  /** Ids de las preguntas donde pidió pista (en cualquier intento), sin repetir. */
  preguntas: string[]
  /** Cuántas pistas pidió en total en esa tarea (suma de intentos). */
  total: number
}

/**
 * Por tarea, en qué preguntas pidió pista este alumno. Sólo de tareas de los
 * grupos de ESTE docente (si el alumno está en grupos de otro docente, no se
 * ve). La usa la ficha del alumno. Sin la 063, `[]`.
 */
export async function pistasDelAlumno(teacherId: string, userId: string): Promise<PistasDeUnaTarea[]> {
  if (!(await tieneLa063())) return []
  const filas = (await sql`
    SELECT p.assignment_id, p.question_id, q.title
    FROM pistas_en_tareas p
    JOIN classroom_assignments a ON a.id = p.assignment_id
    JOIN classrooms c ON c.id = a.classroom_id AND c.teacher_id = ${teacherId}
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE p.user_id = ${userId}
    ORDER BY p.assignment_id, p.pedida_el
  `) as { assignment_id: number; question_id: string; title: string | null }[]
  const porTarea = new Map<number, PistasDeUnaTarea>()
  for (const f of filas) {
    const id = Number(f.assignment_id)
    const t = porTarea.get(id) ?? { assignmentId: id, titulo: f.title ?? '', preguntas: [], total: 0 }
    t.total += 1
    if (!t.preguntas.includes(f.question_id)) t.preguntas.push(f.question_id)
    porTarea.set(id, t)
  }
  return [...porTarea.values()]
}
