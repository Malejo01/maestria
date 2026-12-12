import { MANDAR_A_ALUMNOS } from '@/lib/textos'
import { esIdDeLaBase, esIdDeTexto } from '@/lib/id-valido'
import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { leerGruposParaMandar } from '@/lib/mandar-a-alumno-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/mandar-a-alumno?userId=… | ?invitacionId=…
 *
 * AS2 · Los grupos abiertos del docente donde está ese alumno (o esa invitación
 * todavía sin usar), con su materia: a dónde se le puede mandar una tarea.
 * `disponible` falso sin la 052; `permitido` falso en el plan Aula.
 */
export async function GET(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const userId = searchParams.get('userId')?.trim() || null
  if (userId && !esIdDeTexto(userId)) return NextResponse.json({ error: 'Falta el alumno' }, { status: 400 })
  if (userId && searchParams.has('invitacionId')) {
    return NextResponse.json({ error: MANDAR_A_ALUMNOS.errores.alumnoYInvitacion }, { status: 400 })
  }
  const invitacionId = Number(searchParams.get('invitacionId'))
  const esInvitacion = !userId && esIdDeLaBase(invitacionId)
  if (!userId && !esInvitacion) return NextResponse.json({ error: 'Falta el alumno' }, { status: 400 })

  try {
    return NextResponse.json(await leerGruposParaMandar(teacher, userId ? { userId } : { invitacionId }))
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/mandar-a-alumno', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer los grupos. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
