import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { pendientesDelGrupo } from '@/lib/invitacion-al-entrar-server'
import { claveDeInvitacion, claveDeMiembro, type AlumnoElegible } from '@/lib/elegir-alumnos'
import { bloqueoIndividual } from '@/lib/planes-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/classrooms/[id]/destinatarios
 *
 * AS2 · A quién se le puede mandar una tarea dentro de este grupo: los miembros
 * activos y las invitaciones que todavía no entraron. Sólo del docente dueño.
 * `disponible` es falso sin la migración 052 (la opción «Elegir alumnos» no
 * aparece); `permitido` es falso en el plan Aula (se muestra con su aviso).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const { id } = await params
  const classroomId = Number(id)
  if (!esIdDeLaBase(classroomId)) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupoDeLaLista }, { status: 400 })
  }

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })

    if (!(await tieneLa052())) return NextResponse.json({ disponible: false, permitido: false, alumnos: [] })

    const [miembros, pendientes, bloqueo] = await Promise.all([
      sql`
        SELECT user_id, display_name FROM classroom_members
        WHERE classroom_id = ${classroomId} AND status = 'active' AND user_id <> ${teacher.id}
        ORDER BY display_name ASC, id ASC
      ` as Promise<Record<string, unknown>[]>,
      pendientesDelGrupo(classroomId),
      bloqueoIndividual(teacher.id, teacher.email),
    ])

    const alumnos: AlumnoElegible[] = [
      ...miembros.map((m) => ({
        clave: claveDeMiembro(String(m.user_id)),
        userId: String(m.user_id),
        invitacionId: null,
        nombre: String(m.display_name),
        pendiente: false,
      })),
      ...pendientes.map((i) => ({
        clave: claveDeInvitacion(i.id),
        userId: null,
        invitacionId: i.id,
        nombre: i.nombre,
        pendiente: true,
      })),
    ].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

    return NextResponse.json({ disponible: true, permitido: bloqueo === null, alumnos })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/destinatarios', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer la lista de alumnos. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
