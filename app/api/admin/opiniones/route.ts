import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { NUNCA_EL_NOMBRE, opinionesACsv, resumirOpiniones } from '@/lib/opiniones'
import { leerOpiniones } from '@/lib/opiniones-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * BR4 · Las opiniones de «Me preparo solo». GET: el resumen y las filas; con `?formato=csv`, el CSV.
 * Solo ADMIN_EMAILS; para el resto, 404. El nombre del alumno sale solo si decide `NUNCA_EL_NOMBRE`
 * (BR3 lo reemplaza por el consentimiento de «compartir mi progreso»): hoy, nunca.
 */
export async function GET(req: Request) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  try {
    const filas = await leerOpiniones()
    if (filas === 'sin_migracion') return NextResponse.json({ error: 'Falta correr la migración 072.' }, { status: 409 })
    if (new URL(req.url).searchParams.get('formato') === 'csv') {
      return new NextResponse(opinionesACsv(filas, NUNCA_EL_NOMBRE), {
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="opiniones.csv"' },
      })
    }
    return NextResponse.json({
      resumen: resumirOpiniones(filas),
      opiniones: filas.filter((f) => !f.cerrada).map(({ alumno: _a, alumnoId: _i, ...f }) => f),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/opiniones', operation: 'GET' })
    return NextResponse.json({ error: 'No se pudieron leer las opiniones' }, { status: 500 })
  }
}
