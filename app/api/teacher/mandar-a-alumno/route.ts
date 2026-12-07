import { MANDAR_A_ALUMNOS } from '@/lib/textos'
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { bloqueoIndividual } from '@/lib/planes-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

type Fila = Record<string, unknown>

/**
 * GET /api/teacher/mandar-a-alumno?userId=… | ?invitacionId=…
 *
 * AS2 · Los grupos abiertos del docente donde está ese alumno (o esa invitación
 * todavía sin usar), con su materia: a dónde se le puede mandar una tarea.
 * `disponible` falso sin la 052; `permitido` falso en el plan Aula.
 */
export async function GET(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Solo docentes' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const userId = searchParams.get('userId')?.trim() || null
  if (userId && searchParams.has('invitacionId')) {
    return NextResponse.json({ error: MANDAR_A_ALUMNOS.errores.alumnoYInvitacion }, { status: 400 })
  }
  const invitacionId = Number(searchParams.get('invitacionId'))
  const esInvitacion = !userId && Number.isInteger(invitacionId) && invitacionId > 0
  if (!userId && !esInvitacion) return NextResponse.json({ error: 'Falta el alumno' }, { status: 400 })

  try {
    if (!(await tieneLa052())) return NextResponse.json({ disponible: false, permitido: false, grupos: [] })

    const filas = (
      userId
        ? await sql`
            SELECT c.id AS grupo_id, c.name AS grupo, p.id AS materia_id, p.subject_name AS materia
            FROM classroom_members m
            JOIN classrooms c ON c.id = m.classroom_id
            JOIN teacher_programs p ON p.id = c.teacher_program_id
            WHERE c.teacher_id = ${teacher.id} AND c.status = 'open'
              AND m.user_id = ${userId} AND m.status = 'active'
            ORDER BY p.subject_name ASC, c.id ASC
          `
        : await sql`
            SELECT c.id AS grupo_id, c.name AS grupo, p.id AS materia_id, p.subject_name AS materia
            FROM classroom_invitations i
            JOIN classrooms c ON c.id = i.classroom_id
            JOIN teacher_programs p ON p.id = c.teacher_program_id
            WHERE c.teacher_id = ${teacher.id} AND c.status = 'open' AND i.id = ${invitacionId}
            ORDER BY p.subject_name ASC, c.id ASC
          `
    ) as Fila[]

    const bloqueo = await bloqueoIndividual(teacher.id, teacher.email)
    return NextResponse.json({
      disponible: true,
      permitido: bloqueo === null,
      grupos: filas.map((f) => ({
        classroomId: Number(f.grupo_id),
        nombre: String(f.grupo),
        materiaId: Number(f.materia_id),
        materia: String(f.materia),
      })),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/mandar-a-alumno', operation: 'GET' })
    return NextResponse.json({ error: 'No se pudieron leer los grupos' }, { status: 500 })
  }
}
