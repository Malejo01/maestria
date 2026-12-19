import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { captureRouteFailure } from '@/lib/observability'
import { crearInstitucionDelPortal, datosDeInstitucionValidos, listarInstituciones } from '@/lib/portal-institucion-server'
import { ADMIN_INSTITUCIONES as T, ERRORES_API } from '@/lib/textos'
import { noSePudo, pedidoInvalido, sinMigracion } from './respuestas'

/**
 * BV2 · Los institutos del portal (migración 074). GET: la lista. POST { nombre, slug, descripcion, carreras }: crea uno
 * con el portal apagado. Solo ADMIN_EMAILS; para el resto, 404. (El POST de /api/admin/instituciones es el de BC2.)
 */
export const runtime = 'nodejs'

export async function GET() {
  if (!(await getAdminViewer())) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  try {
    const instituciones = await listarInstituciones()
    if (instituciones === 'sin_migracion') return sinMigracion()
    return NextResponse.json({ instituciones })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal', operation: 'GET' })
    return NextResponse.json({ error: T.noSePudo }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const cuerpo = await leerCuerpoJson(req)
  if (!cuerpo) return pedidoInvalido()
  const datos = datosDeInstitucionValidos(cuerpo)
  if (!datos) return NextResponse.json({ error: T.errores.datos, campo: 'datos' }, { status: 400 })
  try {
    const r = await crearInstitucionDelPortal(datos, admin.email ?? admin.displayName)
    if (r.ok) return NextResponse.json({ id: r.id })
    if (r.motivo === 'sin_migracion') return sinMigracion()
    if (r.motivo === 'slug_repetido') return NextResponse.json({ error: T.errores.slugRepetido, campo: 'slug' }, { status: 409 })
    return NextResponse.json({ error: T.errores.datos, campo: 'datos' }, { status: 400 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal', operation: 'POST' })
    return noSePudo()
  }
}
