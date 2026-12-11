import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { borrarInvitacion } from '@/lib/alumnos-docente-server'
import { leerPreparacionDe, validarPreparacionDelPedido } from '@/lib/fichas-server'
import { guardarPreparacionDeInvitacion, tieneLa051 } from '@/lib/preparacion-server'
import { FICHA_PREPARACION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

function idDe(valor: string): number | null {
  const id = Number(valor)
  return esIdDeLaBase(id) ? id : null
}

/**
 * GET /api/teacher/alumnos/invitaciones/[id] — AE4: qué prepara y para cuándo
 * (`hayLa051` false sin la migración 051).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Solo docentes' }, { status: 403 })
  const invitacionId = idDe((await params).id)
  if (!invitacionId) return NextResponse.json({ error: 'Invitación inválida' }, { status: 400 })

  try {
    const lectura = await leerPreparacionDe(teacher.id, { invitacionId })
    if (!lectura) return NextResponse.json({ error: 'Esa invitación no existe' }, { status: 404 })
    return NextResponse.json(lectura)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/invitaciones/[id]', operation: 'GET' })
    return NextResponse.json(
      { error: 'No se pudo leer', details: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    )
  }
}

/**
 * PATCH /api/teacher/alumnos/invitaciones/[id] — { preparacion: { tipo, otro, fecha } }
 *
 * AE4: lo mismo que la ficha de un alumno, para quien todavía no entró. 400 con
 * `errores` por campo; 409 sin la migración 051.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Solo docentes' }, { status: 403 })
  const invitacionId = idDe((await params).id)
  if (!invitacionId) return NextResponse.json({ error: 'Invitación inválida' }, { status: 400 })

  try {
    const cuerpo = (await req.json().catch(() => null)) as { preparacion?: unknown } | null
    const validada = validarPreparacionDelPedido(cuerpo?.preparacion)
    if (!validada.ok) {
      return NextResponse.json({ error: Object.values(validada.errores)[0], errores: validada.errores }, { status: 400 })
    }
    if (!(await tieneLa051())) return NextResponse.json({ error: FICHA_PREPARACION.sinActualizar }, { status: 409 })
    const guardada = await guardarPreparacionDeInvitacion(teacher.id, invitacionId, validada.preparacion)
    if (!guardada) return NextResponse.json({ error: 'Esa invitación no existe' }, { status: 404 })
    return NextResponse.json({ preparacion: validada.preparacion })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/invitaciones/[id]', operation: 'PATCH' })
    return NextResponse.json(
      { error: 'No se pudo guardar', details: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    )
  }
}

/**
 * DELETE /api/teacher/alumnos/invitaciones/[id]
 *
 * Saca del listado a un alumno que el docente agregó y todavía no entró. No
 * toca a nadie que ya esté en el grupo.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Solo docentes' }, { status: 403 })

  const invitacionId = Number((await params).id)
  if (!esIdDeLaBase(invitacionId)) {
    return NextResponse.json({ error: 'Invitación inválida' }, { status: 400 })
  }

  try {
    const borrada = await borrarInvitacion(teacher.id, invitacionId)
    if (!borrada) return NextResponse.json({ error: 'Esa invitación no existe' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/invitaciones/[id]', operation: 'DELETE' })
    return NextResponse.json(
      { error: 'No se pudo quitar', details: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    )
  }
}
