import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { nombreVisible, opinionesACsv, resumirOpiniones } from '@/lib/opiniones'
import { decideNombreConsentido } from '@/lib/progreso-compartido-server'
import { leerOpiniones } from '@/lib/opiniones-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BR4 · Las opiniones de «Me preparo solo». GET: el resumen y las filas; con `?formato=csv`, el CSV.
 * Solo ADMIN_EMAILS; para el resto, 404. El nombre del alumno sale solo de las materias donde aceptó compartir su progreso (BR3).
 */
export async function GET(req: Request) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  try {
    const filas = await leerOpiniones()
    if (filas === 'sin_migracion') return NextResponse.json({ error: ERRORES_API.faltaCorrerLaMigracion072 }, { status: 409 })
    const decide = await decideNombreConsentido()
    if (new URL(req.url).searchParams.get('formato') === 'csv') {
      return new NextResponse(opinionesACsv(filas, decide), {
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="opiniones.csv"' },
      })
    }
    return NextResponse.json({
      resumen: resumirOpiniones(filas),
      opiniones: filas.filter((f) => !f.cerrada).map(({ alumno: _a, alumnoId: _i, materiaId: _m, ...f }) => ({ ...f, alumno: nombreVisible({ alumno: _a, alumnoId: _i, materiaId: _m }, decide) })),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/opiniones', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noSePudieronLeerLasOpiniones }, { status: 500 })
  }
}
