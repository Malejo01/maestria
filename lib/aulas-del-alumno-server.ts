import { sinMarcaDeVersion } from '@/lib/duplicar-tarea'
import { sql } from '@/lib/db'
import type { Viewer } from '@/lib/auth-session'
import { assignmentState } from '@/lib/classrooms'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { conIntentosDeMas } from '@/lib/intentos-de-mas-server'
import { pendientesDeFila } from '@/lib/nota-parcial'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { abiertosDeLaColumna, abiertosVivos, filtrarUnidades } from '@/lib/practica-temas'

const modalidadDe = (valor: unknown): 'curso' | 'particular' | null => (valor === 'curso' || valor === 'particular' ? valor : null)

/**
 * EQC13.2 · ¿Hizo alguna tarea de un grupo? Solo se pregunta cuando no está en ninguno. Si no se puede leer, no.
 * `attempt_number` lo llevan solo los intentos de una tarea y queda si la tarea se quita (como `tarea_quitada`).
 */
async function hizoTareasDeUnGrupo(userId: string): Promise<boolean> {
  try {
    const filas = (await sql`
      SELECT EXISTS (SELECT 1 FROM quiz_attempts
                     WHERE user_id = ${userId} AND (assignment_id IS NOT NULL OR attempt_number IS NOT NULL)) AS hay
    `) as { hay: boolean }[]
    return filas[0]?.hay === true
  } catch {
    return false
  }
}

/**
 * Las aulas de un alumno, con el temario y las tareas en el estado que le
 * corresponde a él. Las usan la ruta GET /api/student/classrooms y la página
 * «Mis tareas» (AM8: se lee en el servidor y la pantalla llega con la lista).
 * Lanza si la base falla: quien llama decide qué hacer.
 */
export async function aulasDelAlumno(viewer: Viewer) {
  const filas = (await sql`
    SELECT c.id,
           c.name,
           c.status,
           c.teacher_program_id,
           m.joined_at,
           p.subject_name,
           p.nivel,
           p.grado,
           p.icon_name,
           p.color_name,
           p.units,
           -- AK1: los temas abiertos a la práctica (to_jsonb: sin la 056 la columna no está y da NULL = todo el temario).
           to_jsonb(c) -> 'practica_temas' AS practica_temas,
           p.pedagogy_profile,
           COALESCE(t.name, 'Docente') AS teacher_name,
           -- EQB33.3: sin la 050 la columna no está y da NULL («grupo», como siempre).
           to_jsonb(t) ->> 'modalidad' AS teacher_modalidad,
           -- EQB40.3: con las quitadas, para poder decirle que la sacaron sin otra consulta.
           m.status AS member_status
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    JOIN users t ON t.id = c.teacher_id
    WHERE m.user_id = ${viewer.id} AND m.status IN ('active', 'removed')
    ORDER BY m.joined_at DESC
  `) as Record<string, any>[] // eslint-disable-line @typescript-eslint/no-explicit-any -- la fila SQL llega sin tipo y se lee campo por campo; tiparla obliga a reescribir su consumo
  // De acá en adelante, solo los grupos en los que sigue: de los otros no se lee ni se muestra nada.
  const classroomRows = filas.filter((row) => row.member_status !== 'removed')

  if (classroomRows.length === 0) {
    // CD1: sin grupos también se dice quién mira: el vacío de «Mis tareas» ofrece el plan propio solo a una cuenta.
    const quitada = filas[0]
    if (quitada) return { classrooms: [], viewer: { id: viewer.id, isGuest: viewer.isGuest, displayName: viewer.displayName }, sacada: { modalidad: modalidadDe(quitada.teacher_modalidad) } }
    const salio = await hizoTareasDeUnGrupo(viewer.id)
    return { classrooms: [], viewer: { id: viewer.id, isGuest: viewer.isGuest, displayName: viewer.displayName }, ...(salio ? { salio } : {}) }
  }

  const classroomIds = classroomRows.map((row) => Number(row.id))

  // One query for every assignment across every aula, with this student's
  // attempt count folded in — avoids N+1 when a student is in six aulas.
  const assignmentRowsSinLista = (await sql`
    SELECT a.id,
           a.classroom_id,
           a.teacher_quiz_id,
           a.opens_at,
           a.due_at,
           a.max_attempts,
           a.created_at,
           q.title,
           q.mode,
           q.question_count,
           -- AD1: 'diagnostico' o 'tarea' (to_jsonb: sin la 027 la columna no está y da NULL).
           MAX(to_jsonb(q) ->> 'tipo') AS tipo,
           -- L0: a quién va (to_jsonb: sin la 028 da NULL y todo es del grupo).
           to_jsonb(a) ->> 'solo_user_id'       AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
           COUNT(att.id)::int AS attempts_used,
           -- EQB36.1: el intento sin nada calificado guarda 0, que no es una nota.
           MAX(att.score) FILTER (WHERE att.total_questions > COALESCE(att.ungraded_answers, 0)) AS best_score,
           BOOL_AND(att.total_questions <= COALESCE(att.ungraded_answers, 0)) FILTER (WHERE att.id IS NOT NULL) AS sin_nada_calificado,
           COALESCE(SUM(att.ungraded_answers), 0)::int AS por_corregir,
           MAX(att.score) FILTER (WHERE COALESCE(att.ungraded_answers, 0) = 0) AS mejor_completo,
           MAX((att.score * (att.total_questions - att.ungraded_answers) + att.ungraded_answers * 10.0) / NULLIF(att.total_questions, 0)) FILTER (WHERE att.ungraded_answers > 0) AS tope_pendiente,
           -- AU6c: el último intento DE ESTE alumno (el join ya filtra por viewer): «Ver cómo me fue».
           (ARRAY_AGG(att.id ORDER BY att.completed_at DESC NULLS LAST, att.id DESC) FILTER (WHERE att.id IS NOT NULL))[1] AS ultimo_intento_id,
           -- EQD4.3: cuándo fue el último (lo recién hecho no se pliega) y todos (una corrección puede ser de uno anterior).
           MAX(att.completed_at) AS ultimo_intento_el,
           ARRAY_AGG(att.id) FILTER (WHERE att.id IS NOT NULL) AS intentos_ids
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    LEFT JOIN quiz_attempts att
      ON att.assignment_id = a.id AND att.user_id = ${viewer.id}
    WHERE a.classroom_id = ANY(${classroomIds})
    GROUP BY a.id, q.title, q.mode, q.question_count
    ORDER BY a.created_at DESC
  `) as Record<string, any>[] // eslint-disable-line @typescript-eslint/no-explicit-any -- la fila SQL llega sin tipo y se lee campo por campo; tiparla obliga a reescribir su consumo
  // AD3a: las tareas para varios traen su lista (sin la 052 no cambia nada).
  const assignmentRows = await conIntentosDeMas(await conDestinatarios(assignmentRowsSinLista), viewer.id)

  const now = new Date()

  const classrooms = classroomRows.map((row) => {
    const assignments = assignmentRows
      .filter((assignment) => Number(assignment.classroom_id) === Number(row.id))
      // L0: las del grupo y las que son sólo para él. Nunca las de otro.
      .filter((assignment) => visibleParaAlumno(destinatarioDeFila(assignment), viewer.id))
      .map((assignment) => {
        const window = {
          opensAt: assignment.opens_at ? new Date(assignment.opens_at).toISOString() : null,
          dueAt: assignment.due_at ? new Date(assignment.due_at).toISOString() : null,
          maxAttempts: assignment.max_attempts === null ? null : Number(assignment.max_attempts),
        }

        return {
          id: Number(assignment.id),
          teacherQuizId: Number(assignment.teacher_quiz_id),
          // EQD4.1: el original marcado se puede volver a mandar.
          title: sinMarcaDeVersion(String(assignment.title)),
          mode: assignment.mode,
          questionCount: Number(assignment.question_count),
          createdAt: assignment.created_at,
          tipo: assignment.tipo === 'diagnostico' ? ('diagnostico' as const) : ('tarea' as const),
          ...window,
          attemptsUsed: Number(assignment.attempts_used ?? 0),
          // AK: un diagnóstico no es una nota: el servidor no la manda.
          bestScore: assignment.tipo === 'diagnostico' || assignment.best_score === null ? null : Number(assignment.best_score),
          ...(assignment.tipo !== 'diagnostico' && assignment.sin_nada_calificado ? { sinCalificar: true } : {}),
          // EQB39.2: con una nota a la vista y algo sin corregir, es «por ahora».
          ...(assignment.tipo !== 'diagnostico' && assignment.best_score !== null && pendientesDeFila({ ...assignment, sin_calificar: assignment.por_corregir }) > 0 ? { porCorregir: Number(assignment.por_corregir) } : {}),
          // AU6c: un diagnóstico no devuelve cómo le fue al alumno (AO2): sin intento para abrir.
          ultimoIntentoId: assignment.tipo === 'diagnostico' || assignment.ultimo_intento_id == null ? null : String(assignment.ultimo_intento_id),
          ...(assignment.ultimo_intento_el ? { ultimoIntentoEl: new Date(assignment.ultimo_intento_el).toISOString() } : {}),
          ...(assignment.tipo !== 'diagnostico' && Array.isArray(assignment.intentos_ids) ? { intentosIds: assignment.intentos_ids.map(String) } : {}),
          state: assignmentState(window, Number(assignment.attempts_used ?? 0), now, row.status),
        }
      })

    return {
      id: Number(row.id),
      name: row.name,
      status: row.status,
      teacherName: row.teacher_name,
      ...(modalidadDe(row.teacher_modalidad) ? { modalidadDocente: modalidadDe(row.teacher_modalidad)! } : {}),
      subjectName: row.subject_name,
      nivel: row.nivel,
      grado: row.grado,
      iconName: row.icon_name,
      colorName: row.color_name,
      teacherProgramId: Number(row.teacher_program_id),
      units: Array.isArray(row.units) ? row.units : [],
      // AK1: el temario de la práctica: lo que el docente abrió (todo, si no eligió).
      unidadesDePractica: filtrarUnidades(Array.isArray(row.units) ? row.units : [], abiertosVivos(row.units, abiertosDeLaColumna(row.practica_temas))),
      // AE3: la materia todavía espera su programa; el alumno ve la espera.
      programaPendiente: aulaSinPrograma(row.units),
      pedagogyProfile: row.pedagogy_profile ?? undefined,
      joinedAt: row.joined_at,
      assignments,
    }
  })


  // `leidoEl`: el servidor y el navegador miden lo reciente con la misma hora y dibujan el mismo orden.
  return { classrooms, viewer: { id: viewer.id, isGuest: viewer.isGuest, displayName: viewer.displayName }, leidoEl: now.toISOString() }
}
