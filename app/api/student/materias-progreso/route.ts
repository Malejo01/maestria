import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerResumenDeMaterias } from '@/lib/resumen-de-materias-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** BX5 · El estado por tema de las materias de «Me preparo solo»: solo de quien pregunta, y nunca de un invitado. */
/** `?detalle=0`: solo los conteos por materia (sin unidades ni estados por tema), para las listas. */
export async function GET(request?: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  try {
    return NextResponse.json(await leerResumenDeMaterias(viewer.id, { detalle: request ? new URL(request.url).searchParams.get('detalle') !== '0' : true }))
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/materias-progreso', operation: 'lectura' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerTuProgresoProba }, { status: 500 })
  }
}
