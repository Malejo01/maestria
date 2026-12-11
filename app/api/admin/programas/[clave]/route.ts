import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { ESTADOS_DE_PROGRAMA, validarDatosDelPrograma, validarTemario } from '@/lib/programas-compartidos'
import { actualizarPrograma, cambiarEstado, obtenerPrograma } from '@/lib/programas-compartidos-server'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

/**
 * BR1 · Un programa compartido (por id o por slug). GET: el programa completo. PATCH: guarda los datos y el
 * temario editados y/o cambia el estado (publicar, archivar). Si vienen las dos cosas, primero se guarda y
 * después se cambia el estado. Solo ADMIN_EMAILS; para el resto, 404.
 */
const NO_ENCONTRADO = () => NextResponse.json({ error: 'No encontrado' }, { status: 404 })

const cuerpo = z.object({
  nombre: z.unknown().optional(),
  carrera: z.unknown().optional(),
  anio: z.unknown().optional(),
  nivel: z.unknown().optional(),
  temario: z.unknown().optional(),
  estado: z.enum(ESTADOS_DE_PROGRAMA).optional(),
})

export async function GET(_req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const admin = await getAdminViewer()
  if (!admin) return NO_ENCONTRADO()
  try {
    const programa = await obtenerPrograma((await params).clave)
    if (programa === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
    if (!programa) return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })
    return NextResponse.json({ programa })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]', operation: 'GET' })
    return NextResponse.json({ error: T.noSePudo }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ clave: string }> }) {
  const admin = await getAdminViewer()
  if (!admin) return NO_ENCONTRADO()

  const pedido = cuerpo.safeParse(await req.json().catch(() => null))
  if (!pedido.success) return NextResponse.json({ error: T.errores.estadoInvalido }, { status: 400 })
  const { nombre, carrera, anio, nivel, temario, estado } = pedido.data
  const edita = temario !== undefined || nombre !== undefined || carrera !== undefined || anio !== undefined || nivel !== undefined
  if (!edita && !estado) return NextResponse.json({ error: T.errores.estadoInvalido }, { status: 400 })

  try {
    const actual = await obtenerPrograma((await params).clave)
    if (actual === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
    if (!actual) return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })

    if (edita) {
      const datos = validarDatosDelPrograma({
        nombre: nombre ?? actual.nombre,
        carrera: carrera ?? actual.carrera,
        anio: anio === undefined ? actual.anio : anio,
        nivel: nivel ?? actual.nivel,
      })
      if (!datos.ok) return NextResponse.json({ error: datos.error }, { status: 400 })
      const unidades = temario === undefined ? ({ ok: true, unidades: actual.temario } as const) : validarTemario(temario)
      if (!unidades.ok) return NextResponse.json({ error: unidades.error }, { status: 400 })
      const guardado = await actualizarPrograma(actual.id, datos.datos, unidades.unidades)
      if (guardado === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
      if (guardado === 'no_existe') return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })
    }

    if (estado) {
      const cambio = await cambiarEstado(actual.id, estado)
      if (cambio === 'sin_migracion') return NextResponse.json({ error: T.faltaMigracion }, { status: 409 })
      if (cambio === 'no_existe') return NextResponse.json({ error: T.errores.noExiste }, { status: 404 })
      if (cambio === 'transicion') return NextResponse.json({ error: T.errores.estadoInvalido }, { status: 409 })
    }

    const despues = await obtenerPrograma(String(actual.id))
    return NextResponse.json({ ok: true, programa: despues && despues !== 'sin_migracion' ? despues : null })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/programas/[clave]', operation: 'PATCH' })
    return NextResponse.json({ error: T.errores.noSePudoGuardar }, { status: 500 })
  }
}
