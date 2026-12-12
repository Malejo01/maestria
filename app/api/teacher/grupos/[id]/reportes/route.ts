import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { reportesDelGrupo } from '@/lib/reportes-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/grupos/[id]/reportes — M6: lo que los alumnos reportaron en
 * las tareas de este docente en este grupo (sin resolver). Otro docente: 404.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const docente = await getTeacherViewer()
  if (!docente) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const grupoId = Number((await params).id)
  if (!esIdDeLaBase(grupoId)) return NextResponse.json({ error: 'No reconocemos lo que elegiste. Recargá la pantalla y probá de nuevo.' }, { status: 400 })

  try {
    const reportes = await reportesDelGrupo(docente.id, grupoId)
    if (reportes === null) return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    return NextResponse.json({ reportes })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reportes', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer los reportes. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
