import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { validarDatosDelPrograma, validarTemario } from '@/lib/programas-compartidos'
import { crearBorrador } from '@/lib/programas-compartidos-server'
import { ERRORES_API, PROGRAMAS_ADMIN as T } from '@/lib/textos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * K20-1 · POST /api/admin/programas/manual { nombre } — un borrador vacío para completar en el editor, sin IA. Solo admin (404).
 * Nace Superior, sin carrera ni año, con una unidad y un tema de relleno (un temario sin ellos no es válido).
 */
export async function POST(req: Request) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const cuerpo = (await req.json().catch(() => null)) as { nombre?: unknown } | null
  const datos = validarDatosDelPrograma({ nombre: cuerpo?.nombre, carrera: '', anio: null, nivel: 'Superior' })
  if (!datos.ok) return NextResponse.json({ error: datos.error }, { status: 400 })
  const temario = validarTemario([{ name: T.aMano.unidadSembrada, topics: [{ name: T.aMano.temaSembrado }] }])
  if (!temario.ok) return NextResponse.json({ error: temario.error }, { status: 400 })
  try {
    const creado = await crearBorrador({ ...datos.datos, unidades: temario.unidades, perfil: null, archivoNombre: null, creadoPor: admin.id })
    if (creado === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
    return NextResponse.json({ id: creado.id })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas/manual', operation: 'crear' })
    return NextResponse.json({ error: T.errores.noSePudoGuardar }, { status: 500 })
  }
}
