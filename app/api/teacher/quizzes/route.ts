import { leerDocente } from '@/lib/docente-de-quizzes'
import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { sql } from '@/lib/db'
import type { Question, TeacherQuizStatus } from '@/lib/types'
import { captureRouteFailure } from '@/lib/observability'
import { marcarBorrador } from '@/lib/borrador-docente-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { CODIGO_TOPE, errorDeTopesDeCuestionario, TOPES_DOCENTE } from '@/lib/topes-docente'
import { ERRORES_API } from '@/lib/textos'
import { leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { mandadasDesdeFilas, TOPE_DE_MANDADAS } from '@/lib/tarea-docente'

/**
 * Forma del SELECT sobre `teacher_quizzes` — ver
 * scripts/003-teacher-quizzes-and-program-style.sql.
 *
 * `selected_topics` y `questions` son JSONB y quedan `unknown`: esta ruta los
 * reenvía tal cual al cliente sin leerlos, así que afirmar una forma acá sería
 * inventar un contrato que nadie verifica. `mode` y `status` sí llevan su unión
 * porque el CHECK de la tabla la garantiza.
 */
interface TeacherQuizRow {
  id: number
  user_id: string
  teacher_program_id: number
  title: string
  subject_name: string
  mode: 'teorico' | 'practico' | 'mixto'
  status: 'saved' | 'pending_share'
  selected_topics: unknown
  question_count: number
  questions: unknown
  pedagogy_context: string | null
  created_at: Date | null
  updated_at: Date | null
  /** L1: 'tarea' | 'diagnostico' (027), leído con to_jsonb: NULL sin la migración. */
  tipo: string | null
  /** AM5: 'true' si es un borrador (058), leído con to_jsonb: NULL sin la migración. */
  borrador: string | null
}

/**
 * CG6 · A quién se mandó cada tarea de la docente: una fila por asignación, con la cantidad de destinatarios contada en
 * la base (GROUP BY). Solo grupos abiertos de ella y tareas de ella. Sin la 052 no se lee la tabla de destinatarios
 * (la válvula de siempre): las asignaciones individuales siguen contando 1 y las «para varios» no existen.
 */
async function leerMandadas(userId: string) {
  const con052 = await tieneLa052()
  const filas = (con052
    ? await sql`
        SELECT a.teacher_quiz_id, a.classroom_id, c.name, a.due_at, a.opens_at,
               (to_jsonb(a) ->> 'solo_user_id' IS NOT NULL OR to_jsonb(a) ->> 'solo_invitacion_id' IS NOT NULL) AS individual,
               COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false) AS para_varios,
               COUNT(d.assignment_id)::int AS destinatarios,
               p.subject_name,
               ARRAY(
                 SELECT n FROM (
                   SELECT m.display_name AS n FROM classroom_members m
                    WHERE m.classroom_id = a.classroom_id AND m.status = 'active' AND m.user_id <> c.teacher_id
                      AND (to_jsonb(a) ->> 'solo_user_id' IS NULL AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL
                           AND NOT COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false)
                           OR m.user_id = to_jsonb(a) ->> 'solo_user_id'
                           OR m.user_id IN (SELECT x.user_id FROM classroom_assignment_alumnos x WHERE x.assignment_id = a.id))
                   UNION ALL
                   SELECT i.nombre FROM classroom_invitations i
                    WHERE i.classroom_id = a.classroom_id
                      AND (to_jsonb(a) ->> 'solo_user_id' IS NULL AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL
                           AND NOT COALESCE((to_jsonb(a) ->> 'para_varios')::boolean, false)
                           OR i.id = (to_jsonb(a) ->> 'solo_invitacion_id')::int
                           OR i.id IN (SELECT x.invitation_id FROM classroom_assignment_alumnos x WHERE x.assignment_id = a.id))
                 ) nombres ORDER BY n LIMIT 4
               ) AS nombres
        FROM classroom_assignments a
        JOIN classrooms c ON c.id = a.classroom_id
        JOIN teacher_programs p ON p.id = c.teacher_program_id
        LEFT JOIN classroom_assignment_alumnos d ON d.assignment_id = a.id
        WHERE c.teacher_id = ${userId} AND c.status = 'open'
          AND a.teacher_quiz_id IN (SELECT id FROM teacher_quizzes WHERE user_id = ${userId})
        GROUP BY a.id, c.name, p.subject_name
        ORDER BY a.created_at DESC NULLS LAST, a.id DESC
        LIMIT ${TOPE_DE_MANDADAS}
      `
    : await sql`
        SELECT a.teacher_quiz_id, a.classroom_id, c.name, a.due_at, a.opens_at,
               (to_jsonb(a) ->> 'solo_user_id' IS NOT NULL OR to_jsonb(a) ->> 'solo_invitacion_id' IS NOT NULL) AS individual,
               false AS para_varios,
               0 AS destinatarios,
               p.subject_name,
               ARRAY(
                 SELECT m.display_name FROM classroom_members m
                  WHERE m.classroom_id = a.classroom_id AND m.status = 'active' AND m.user_id <> c.teacher_id
                    AND (to_jsonb(a) ->> 'solo_user_id' IS NULL AND to_jsonb(a) ->> 'solo_invitacion_id' IS NULL
                         OR m.user_id = to_jsonb(a) ->> 'solo_user_id')
                  ORDER BY m.display_name LIMIT 4
               ) AS nombres
        FROM classroom_assignments a
        JOIN classrooms c ON c.id = a.classroom_id
        JOIN teacher_programs p ON p.id = c.teacher_program_id
        WHERE c.teacher_id = ${userId} AND c.status = 'open'
          AND a.teacher_quiz_id IN (SELECT id FROM teacher_quizzes WHERE user_id = ${userId})
        ORDER BY a.created_at DESC NULLS LAST, a.id DESC
        LIMIT ${TOPE_DE_MANDADAS}
      `) as Record<string, unknown>[]
  return mandadasDesdeFilas(filas)
}

export async function GET(req: Request) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ quizzes: [] })
  }
  const userId = teacher.id

  try {
    const { searchParams } = new URL(req.url)
    const rawProgramId = searchParams.get('programId')
    const hasProgramFilter = rawProgramId !== null && rawProgramId.trim().length > 0
    const programId = hasProgramFilter ? Number(rawProgramId) : Number.NaN
    const subjectFilter = searchParams.get('subject')?.trim().toLowerCase() || ''
    const modeFilter = searchParams.get('mode')
    const createdAfter = searchParams.get('createdAfter')

    if (hasProgramFilter && !esIdDeLaBase(programId)) {
      return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
    }

    // LS379: el modo y la fecha se filtran en la base (antes se traía toda la lista, con las preguntas de cada tarea, y se
    // filtraba acá). Mismo criterio que tenía el filtro de JavaScript: un modo vacío no filtra; una fecha inválida no
    // filtra; una fila sin fecha cuenta como la época. La materia por texto sigue en JavaScript: el `lower()` de la base
    // y `toLowerCase()` no coinciden en todas las letras, y un cambio ahí haría desaparecer tareas.
    const modo = modeFilter && modeFilter.length > 0 ? modeFilter : null
    const createdAfterTime = createdAfter ? new Date(createdAfter).getTime() : Number.NaN
    // LS379b: se acota a [época, 9999-12-31] para que Postgres siempre pueda leerla (un año de 5 cifras o negativo
    // daba 500). No cambia el resultado: toda fila cuenta desde la época, y después del 9999 no hay ninguna.
    const desde = Number.isNaN(createdAfterTime)
      ? null
      : new Date(Math.min(Math.max(createdAfterTime, 0), Date.UTC(9999, 11, 31, 23, 59, 59))).toISOString()
    const programa = hasProgramFilter ? programId : null
    // LS383: `?resumen=1` es la misma lista sin `questions` (la base ni las lee): para quien solo muestra título y cantidad.
    const resumen = searchParams.get('resumen') === '1'

    const rows = (await sql`
      SELECT id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count,
             CASE WHEN ${resumen}::boolean THEN NULL ELSE questions END AS questions,
             pedagogy_context, created_at, updated_at,
             to_jsonb(q) ->> 'tipo' AS tipo,
             to_jsonb(q) ->> 'borrador' AS borrador
      FROM teacher_quizzes q
      WHERE user_id = ${userId}
        AND (${programa}::int IS NULL OR teacher_program_id = ${programa}::int)
        AND (${modo}::text IS NULL OR mode = ${modo}::text)
        AND (${desde}::timestamptz IS NULL OR COALESCE(created_at, 'epoch'::timestamptz) >= ${desde}::timestamptz)
      ORDER BY created_at DESC
    `) as TeacherQuizRow[]

    const filteredRows = rows
      .filter((quiz) => subjectFilter.length === 0 || (quiz.subject_name || '').toLowerCase().includes(subjectFilter))
      .map((quiz) => {
        if (!resumen) return quiz
        const { questions: _sinPreguntas, ...sinPreguntas } = quiz
        void _sinPreguntas
        return sinPreguntas
      })

    // CG6 · «Mandada a…»: UNA consulta agrupada con las asignaciones de esta docente (sus grupos y sus tareas), no una por tarea.
    // Fuera de `?resumen=1`. Si falla, la lista sale como siempre (sin la línea).
    if (resumen || filteredRows.length === 0) return NextResponse.json({ quizzes: filteredRows })
    const mandadas = await leerMandadas(userId).catch((error) => {
      captureRouteFailure(error, { endpoint: '/api/teacher/quizzes', operation: 'GET mandadas' })
      return null
    })
    const conMandadas = mandadas
      ? filteredRows.map((quiz) => ({ ...quiz, mandadas: mandadas.get(Number(quiz.id)) ?? [] }))
      : filteredRows
    return NextResponse.json({ quizzes: conMandadas })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLasTareasProba },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenGuardarTareas }, { status: 403 })
  }
  const userId = teacher.id

  try {
    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()

    const teacherProgramId = Number(body?.teacherProgramId)
    // LS404: título y materia, texto y sin caracteres de control (el vacío y el largo siguen más abajo).
    const tituloLeido = leerCampo(body?.title, { max: Infinity })
    const materiaLeida = leerCampo(body?.subjectName, { max: Infinity })
    if (!tituloLeido.ok) return NextResponse.json({ error: mensajeDeCampo(tituloLeido.motivo, TOPES_DOCENTE.titulo) }, { status: 400 })
    if (!materiaLeida.ok) return NextResponse.json({ error: mensajeDeCampo(materiaLeida.motivo, TOPES_DOCENTE.nombreDeMateria) }, { status: 400 })
    const title = tituloLeido.valor
    const subjectName = materiaLeida.valor
    const mode = body?.mode === 'practico'
      ? 'practico'
      : body?.mode === 'mixto'
        ? 'mixto'
        : 'teorico'
    const status = (body?.status === 'pending_share' ? 'pending_share' : 'saved') as TeacherQuizStatus
    const selectedTopics = Array.isArray(body?.selectedTopics) ? body.selectedTopics : []
    const questions = (Array.isArray(body?.questions) ? body.questions : []) as Question[]
    // LS404: el contexto pedagógico lo arma la pantalla (varias líneas): con tope y sin controles; si no, 400.
    const contextoLeido = body?.pedagogyContext ? leerCampo(body.pedagogyContext, { max: TOPES_DOCENTE.contextoPedagogico, variasLineas: true }) : null
    if (contextoLeido && !contextoLeido.ok) {
      return NextResponse.json({ error: mensajeDeCampo(contextoLeido.motivo, TOPES_DOCENTE.contextoPedagogico) }, { status: 400 })
    }
    const pedagogyContext = contextoLeido?.valor || null

    if (!esIdDeLaBase(teacherProgramId)) {
      return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
    }

    if (!title) {
      return NextResponse.json({ error: ERRORES_API.faltaElTitulo }, { status: 400 })
    }

    if (!subjectName) {
      return NextResponse.json({ error: ERRORES_API.faltaLaMateria }, { status: 400 })
    }

    if (!Array.isArray(selectedTopics) || selectedTopics.length === 0) {
      return NextResponse.json({ error: ERRORES_API.elegiAlMenosUnTema }, { status: 400 })
    }

    if (!Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json({ error: ERRORES_API.generaLasPreguntasAntesDeGuardar }, { status: 400 })
    }

    // LS273: topes de tamaño antes de tocar la base.
    const excedido = errorDeTopesDeCuestionario({ title, selectedTopics, questions })
    if (excedido) return NextResponse.json({ error: excedido, codigo: CODIGO_TOPE }, { status: 400 })

    const programRows = await sql`
      SELECT id
      FROM teacher_programs
      WHERE id = ${teacherProgramId} AND user_id = ${userId}
      LIMIT 1
    `

    if (programRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.esaMateriaNoEsTuya }, { status: 403 })
    }

    const rows = await sql`
      INSERT INTO teacher_quizzes (
        user_id,
        teacher_program_id,
        title,
        subject_name,
        mode,
        status,
        selected_topics,
        question_count,
        questions,
        pedagogy_context,
        created_at,
        updated_at
      )
      VALUES (
        ${userId},
        ${teacherProgramId},
        ${title},
        ${subjectName},
        ${mode},
        ${status},
        ${JSON.stringify(selectedTopics)},
        ${questions.length},
        ${JSON.stringify(questions)},
        ${pedagogyContext},
        NOW(),
        NOW()
      )
      RETURNING id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at
    `

    // AM5: «Primero revisar, después guardar». Con la 058 queda como borrador; sin ella,
    // el cuestionario normal de siempre. Si no se pudo marcar, no queda un cuestionario
    // asignable a medias: se borra y el error sube.
    let borrador = false
    if (body?.borrador === true) {
      try {
        borrador = (await marcarBorrador(Number(rows[0].id), userId, true)) === 'hecho'
      } catch (error) {
        await sql`DELETE FROM teacher_quizzes WHERE id = ${Number(rows[0].id)} AND user_id = ${userId}`
        throw error
      }
    }

    return NextResponse.json({ quiz: { ...rows[0], borrador: borrador ? 'true' : null } })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosGuardarLaTareaProba },
      { status: 500 }
    )
  }
}
