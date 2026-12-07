import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { institucionesActivas } from '@/lib/instituciones'
import { crearInstitucion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'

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
  if (!nombre.trim() || !email) return NextResponse.json({ error: 'Faltan el nombre o el mail de la coordinación' }, { status: 400 })
  try {
    const filas = (await sql`SELECT id FROM users WHERE LOWER(email) = ${email} AND COALESCE(role, 'ALUMNO') = 'DOCENTE' LIMIT 1`) as { id: string }[]
    if (!filas[0]) return NextResponse.json({ error: 'No hay un docente con ese mail' }, { status: 404 })
    const id = await crearInstitucion(nombre, filas[0].id, admin.id)
    if (!id) return NextResponse.json({ error: 'No se pudo crear (¿la migración 066 corrió? ¿ya integra otra?)' }, { status: 409 })
    return NextResponse.json({ id })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones', operation: 'crear' })
    return NextResponse.json({ error: 'No pudimos crear la institución' }, { status: 500 })
  }
}
