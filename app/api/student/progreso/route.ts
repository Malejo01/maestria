import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerProgresoDelAlumno } from '@/lib/progreso-del-alumno-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** AZ2 · Mi progreso por tema: sólo los datos de quien pregunta. */
export async function GET() {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  try {
    return NextResponse.json({ temas: await leerProgresoDelAlumno(viewer.id) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/progreso', operation: 'lectura' })
    return NextResponse.json({ error: 'No pudimos leer tu progreso. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
