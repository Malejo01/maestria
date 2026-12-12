import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { LARGO_MAXIMO_NOMBRE_DE_GRUPO } from '@/lib/classrooms'
import { leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import { getTeacherViewer } from '@/lib/auth-session'
import { createUniqueJoinCode } from '@/lib/classrooms-server'
import { captureRouteFailure } from '@/lib/observability'
import { classroomDailyNewGuestLimit, countNewGuestsInClassroom } from '@/lib/classroom-guest-cap'
import { lugaresPorGrupoDelDocente } from '@/lib/alumnos-docente-server'
import { bloqueoParaCrearGrupo, bloqueoParaGenerar } from '@/lib/planes-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

// GET /api/teacher/classrooms — every aula of the signed-in teacher, with the
// two counts the dashboard cards show, plus how close each aula is to today's
// cap of new guests so the teacher finds out before a student is turned away.
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: 'Solo docentes pueden ver grupos' }, { status: 403 })
  }

  try {
    const rows = await sql`
      SELECT c.id,
             c.teacher_program_id,
             c.name,
             c.join_code,
             c.status,
             c.created_at,
             p.subject_name,
             p.nivel,
             p.grado,
             p.icon_name,
             p.color_name,
             (SELECT COUNT(*)::int FROM classroom_members m
               WHERE m.classroom_id = c.id AND m.status = 'active') AS member_count,
             -- L0: las tareas del grupo; lo armado para un solo alumno no cuenta.
             (SELECT COUNT(*)::int FROM classroom_assignments a
               WHERE a.classroom_id = c.id
                 AND COALESCE(to_jsonb(a) ->> 'solo_user_id', to_jsonb(a) ->> 'solo_invitacion_id') IS NULL) AS assignment_count
      FROM classrooms c
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.teacher_id = ${teacher.id}
      ORDER BY c.created_at DESC
    `

    // La misma función que usa el join para decidir el corte, no una copia
    // del SQL: lo que ve el docente tiene que ser exactamente lo que se aplica.
    // Una consulta por aula, en paralelo; un docente tiene un puñado.
    const guestJoinLimit = classroomDailyNewGuestLimit()
    const newGuestCounts = await Promise.all(rows.map((row) => countNewGuestsInClassroom(Number(row.id))))

    // AT3: los alumnos de cada grupo se cuentan como el cupo del plan (con los invitados que no entraron).
    // Si la lectura falla, la tarjeta vuelve a mostrar sólo a los que entraron (`member_count`).
    const lugares = await lugaresPorGrupoDelDocente(teacher.id).catch((error) => {
      captureRouteFailure(error, { endpoint: '/api/teacher/classrooms', operation: 'lugares' })
      return null
    })

    return NextResponse.json({
      classrooms: rows.map((row, index) => ({
        ...row,
        invited_count: lugares?.get(Number(row.id))?.invitados ?? 0,
        student_count: lugares?.get(Number(row.id))?.total ?? Number(row.member_count ?? 0),
        new_guests_today: newGuestCounts[index],
        guest_join_limit: guestJoinLimit,
      })),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms', operation: 'GET' })
    return NextResponse.json(
      { error: 'No pudimos obtener los grupos. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}

// POST /api/teacher/classrooms — create an aula for one of the teacher's own
// programs. The join code is generated here; the teacher never picks it.
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: 'Solo docentes pueden crear grupos' }, { status: 403 })
  }

  // Plan vencido: modo solo lectura (lib/planes.ts).
  const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email)
  if (bloqueo) return bloqueo
  // B1: en el plan Aula, hasta los cursos pagos.
  const sinCursos = await bloqueoParaCrearGrupo(teacher.id, teacher.email)
  if (sinCursos) return sinCursos

  try {
    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    const teacherProgramId = Number(body?.teacherProgramId)
    // LS404: texto y sin caracteres de control. El vacío y el largo los siguen diciendo los mensajes de abajo.
    const nombreLeido = leerCampo(body?.name, { max: Infinity })
    const name = nombreLeido.ok ? nombreLeido.valor : ''

    if (!esIdDeLaBase(teacherProgramId)) {
      return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
    }

    if (!nombreLeido.ok) {
      return NextResponse.json({ error: mensajeDeCampo(nombreLeido.motivo, LARGO_MAXIMO_NOMBRE_DE_GRUPO) }, { status: 400 })
    }

    if (!name) {
      return NextResponse.json({ error: 'Poné un nombre al grupo (por ejemplo "3° A turno mañana")' }, { status: 400 })
    }
    if (name.length > LARGO_MAXIMO_NOMBRE_DE_GRUPO) {
      return NextResponse.json({ error: `El nombre del aula puede tener hasta ${LARGO_MAXIMO_NOMBRE_DE_GRUPO} caracteres.` }, { status: 400 })
    }

    const programRows = await sql`
      SELECT id, subject_name, nivel, grado
      FROM teacher_programs
      WHERE id = ${teacherProgramId} AND user_id = ${teacher.id} AND status = 'active'
      LIMIT 1
    `

    if (programRows.length === 0) {
      return NextResponse.json({ error: 'Esa materia no es tuya.' }, { status: 403 })
    }

    const joinCode = await createUniqueJoinCode()

    const rows = await sql`
      INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status, created_at, updated_at)
      VALUES (${teacher.id}, ${teacherProgramId}, ${name}, ${joinCode}, 'open', NOW(), NOW())
      RETURNING id, teacher_program_id, name, join_code, status, created_at
    `

    return NextResponse.json({
      classroom: {
        ...rows[0],
        subject_name: programRows[0].subject_name,
        nivel: programRows[0].nivel,
        grado: programRows[0].grado,
        member_count: 0,
        assignment_count: 0,
      },
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos crear el grupo. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}
