import { assignmentState } from '@/lib/classrooms'
import { sql } from '@/lib/db'
import { destinatarioDeFila, esDelGrupo } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { sinMarcaDeVersion } from '@/lib/duplicar-tarea'
import type { StudentAssignment } from '@/lib/types'

export interface VistaDelCurso {
  /** Los cursos abiertos de la docente, para elegir cuál mirar. */
  cursos: { id: number; nombre: string }[]
  curso: { id: number; nombre: string; materia: string; docente: string }
  /** Las tareas del grupo, como las ve quien recién entra: sin intentos ni notas de nadie. */
  tareas: (StudentAssignment & { teacherQuizId: number })[]
}

/**
 * EQE6.3 (J11) · «Ver como alumno» con un curso real: lo que ve alguien que recién entra a un curso de ESTA docente. Solo lectura:
 * no crea ninguna membresía, no lee a ningún alumno (ni sus intentos, ni las tareas mandadas a una persona o a varias) y el filtro
 * por `teacher_id` va en cada consulta. null: no tiene cursos abiertos, o el que pide no es suyo.
 */
export async function vistaDelCurso(teacherId: string, pedido: number | null, ahora = new Date()): Promise<VistaDelCurso | null> {
  const cursos = (await sql`
    SELECT c.id, c.name, p.subject_name, COALESCE(u.name, 'Docente') AS docente
    FROM classrooms c
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    JOIN users u ON u.id = c.teacher_id
    WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
    ORDER BY c.created_at DESC, c.id DESC
    LIMIT 100
  `) as { id: number; name: string; subject_name: string; docente: string }[]
  const elegido = pedido === null ? cursos[0] : cursos.find((c) => Number(c.id) === pedido)
  if (!elegido) return null

  const filas = (await sql`
    SELECT a.id, a.teacher_quiz_id, a.opens_at, a.due_at, a.max_attempts, a.created_at, q.title, q.mode, q.question_count,
           to_jsonb(q) ->> 'tipo' AS tipo,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id AND c.teacher_id = ${teacherId}
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.classroom_id = ${Number(elegido.id)}
    ORDER BY a.created_at DESC
    LIMIT 300
  `) as Record<string, unknown>[]
  const iso = (v: unknown) => (v ? new Date(v as string | Date).toISOString() : null)
  const orden = { disponible: 0, programada: 1 } as Record<string, number>

  const tareas = (await conDestinatarios(filas))
    .filter((f) => esDelGrupo(destinatarioDeFila(f)))
    .map((f) => {
      const ventana = { opensAt: iso(f.opens_at), dueAt: iso(f.due_at), maxAttempts: f.max_attempts == null ? null : Number(f.max_attempts) }
      return {
        id: Number(f.id),
        teacherQuizId: Number(f.teacher_quiz_id),
        title: sinMarcaDeVersion(String(f.title)),
        mode: f.mode as StudentAssignment['mode'],
        questionCount: Number(f.question_count),
        createdAt: iso(f.created_at) ?? '',
        tipo: f.tipo === 'diagnostico' ? ('diagnostico' as const) : ('tarea' as const),
        ...ventana,
        attemptsUsed: 0,
        bestScore: null,
        ultimoIntentoId: null,
        state: assignmentState(ventana, 0, ahora),
      }
    })
    .sort((a, b) => (orden[a.state] ?? 2) - (orden[b.state] ?? 2) || String(a.dueAt ?? '9').localeCompare(String(b.dueAt ?? '9')))

  return {
    cursos: cursos.map((c) => ({ id: Number(c.id), nombre: c.name })),
    curso: { id: Number(elegido.id), nombre: elegido.name, materia: elegido.subject_name, docente: elegido.docente },
    tareas,
  }
}
