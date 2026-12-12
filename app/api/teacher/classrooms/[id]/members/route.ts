import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { getTeacherViewer } from '@/lib/auth-session'
import { getClassroomMembers, getOwnedClassroom } from '@/lib/classrooms-server'
import { captureRouteFailure } from '@/lib/observability'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import { idsDeAlumnos } from '@/lib/ids-de-alumnos'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: 'Solo docentes pueden ver la lista de alumnos' }, { status: 403 })
  }

  const { id } = await params
  const classroomId = Number(id)
  if (!Number.isFinite(classroomId) || classroomId <= 0) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    }

    return NextResponse.json({ members: await getClassroomMembers(classroomId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/members', operation: 'GET' })
    return NextResponse.json(
      { error: 'No pudimos obtener la lista de alumnos. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}

/**
 * POST — copy the roster from another of the teacher's aulas.
 *
 * This is the "reusar alumnos" flow: a teacher who gives three subjects to the
 * same course shouldn't have to re-distribute a code each time. Students that
 * are already members are left untouched (ON CONFLICT DO NOTHING), and a
 * previously removed student is reinstated rather than duplicated.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: 'Solo docentes pueden agregar alumnos' }, { status: 403 })
  }

  // Copiar alumnos de otro grupo propio no suma personas nuevas (ya cuentan),
  // pero con el plan vencido no se suma a nadie (lib/planes.ts).
  const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email)
  if (bloqueo) return bloqueo

  const { id } = await params
  const classroomId = Number(id)
  if (!Number.isFinite(classroomId) || classroomId <= 0) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const classroom = await getOwnedClassroom(classroomId, teacher.id)
    if (!classroom) {
      return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    }

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    const sourceClassroomId = Number(body?.sourceClassroomId)

    if (!Number.isFinite(sourceClassroomId) || sourceClassroomId <= 0) {
      return NextResponse.json({ error: 'Elegí el grupo de origen' }, { status: 400 })
    }

    if (sourceClassroomId === classroomId) {
      return NextResponse.json({ error: 'El grupo de origen y el de destino son el mismo' }, { status: 400 })
    }

    const source = await getOwnedClassroom(sourceClassroomId, teacher.id)
    if (!source) {
      return NextResponse.json({ error: 'Ese grupo de origen no es tuyo.' }, { status: 403 })
    }

    // O7: `userIds` elige a quiénes traer (todos, si no viene). Sólo cuentan
    // los que están activos en el grupo de origen: un id ajeno no entra.
    const elegidos = idsDeAlumnos(body?.userIds)
    if (elegidos !== null && elegidos.length === 0) {
      return NextResponse.json({ error: 'Elegí al menos un alumno' }, { status: 400 })
    }

    const inserted = await sql`
      INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at, updated_at)
      SELECT ${classroomId}, m.user_id, m.display_name, m.is_verified, 'active', NOW(), NOW()
      FROM classroom_members m
      WHERE m.classroom_id = ${sourceClassroomId} AND m.status = 'active'
        AND (${elegidos}::text[] IS NULL OR m.user_id = ANY(${elegidos}::text[]))
      ON CONFLICT (classroom_id, user_id) DO UPDATE
        SET status = 'active', updated_at = NOW()
      RETURNING id
    `

    if (inserted.length > 0) marcarHitoDespues(teacher.id, 'primer_alumno', { deGrupo: classroomId }) // AW1
    return NextResponse.json({ copied: inserted.length, members: await getClassroomMembers(classroomId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/members', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos copiar los alumnos. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}
