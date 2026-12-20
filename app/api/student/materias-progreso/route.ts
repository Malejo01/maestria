import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerResumenDeMaterias } from '@/lib/resumen-de-materias-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** BX5 · El estado por tema de las materias de «Me preparo solo»: solo de quien pregunta, y nunca de un invitado. */
export async function GET() {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  try {
    return NextResponse.json(await leerResumenDeMaterias(viewer.id))
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/materias-progreso', operation: 'lectura' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerTuProgresoProba }, { status: 500 })
  }
}
