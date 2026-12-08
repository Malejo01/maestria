import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { institucionesActivas } from '@/lib/instituciones'
import { crearInstitucion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BC2 · POST /api/admin/instituciones { nombre, coordinacionEmail } — da de alta una
 * institución y deja a ese docente como coordinación. Solo ADMIN_EMAILS (404 para el resto,
 * también en el proxy) y solo con MAESTRIA_INSTITUCIONES=1. En este primer corte nadie se
 * arma una institución solo.
 */
export async function POST(req: Request) {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const admin = await getAdminViewer()
  if (!admin) return new NextResponse(null, { status: 404 })
  const cuerpo = (await req.json().catch(() => null)) as { nombre?: unknown; coordinacionEmail?: unknown } | null
  const nombre = typeof cuerpo?.nombre === 'string' ? cuerpo.nombre : ''
  const email = typeof cuerpo?.coordinacionEmail === 'string' ? cuerpo.coordinacionEmail.trim().toLowerCase() : ''
  if (!nombre.trim() || !email) return NextResponse.json({ error: INSTITUCION.errores.faltanDatos }, { status: 400 })
  try {
    const filas = (await sql`SELECT id FROM users WHERE LOWER(email) = ${email} AND COALESCE(role, 'ALUMNO') = 'DOCENTE' LIMIT 1`) as { id: string }[]
    if (!filas[0]) return NextResponse.json({ error: INSTITUCION.errores.sinDocente }, { status: 404 })
    const r = await crearInstitucion(nombre, filas[0].id, admin.id)
    if (r.ok) return NextResponse.json({ id: r.id })
    // Un docente integra una sola institución: es un conflicto, no una falla del servidor.
    if (r.motivo === 'ya_integra') return NextResponse.json({ error: INSTITUCION.errores.yaIntegra }, { status: 409 })
    if (r.motivo === 'nombre') return NextResponse.json({ error: INSTITUCION.errores.faltanDatos }, { status: 400 })
    return NextResponse.json({ error: INSTITUCION.errores.noSePudoCrear }, { status: 503 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones', operation: 'crear' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosCrear }, { status: 500 })
  }
}
