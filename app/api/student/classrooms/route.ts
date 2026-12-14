import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { aulasDelAlumno } from '@/lib/aulas-del-alumno-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * GET /api/student/classrooms — "Mis aulas".
 *
 * Returns every aula the viewer belongs to, each with the teacher's temario
 * (for free practice) and the assignments with their state computed for this
 * particular student. Guests and signed-in students take the same path.
 */
export async function GET() {
  const viewer = await getViewer()
  if (!viewer) {
    return NextResponse.json({ classrooms: [] })
  }

  try {
    return NextResponse.json(await aulasDelAlumno(viewer))
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/classrooms', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerTusGruposProba },
      { status: 500 }
    )
  }
}
