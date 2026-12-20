import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { esIdDeLaBase } from '@/lib/id-valido'
import { DIAS_DEL_LINK_PERSONAL } from '@/lib/links-personales'
import { crearLinkPersonal, revocarLinksPersonales } from '@/lib/links-personales-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** El pedido: el grupo y el alumno. Cualquier otra cosa es un pedido mal hecho. */
async function leerPedido(req: Request): Promise<{ classroomId: number; userId: string } | null> {
  const cuerpo = (await req.json().catch(() => null)) as { classroomId?: unknown; userId?: unknown } | null
  const classroomId = Number(cuerpo?.classroomId)
  const userId = typeof cuerpo?.userId === 'string' ? cuerpo.userId.trim() : ''
  if (!esIdDeLaBase(classroomId) || !userId || userId.length > 100) return null
  return { classroomId, userId }
}

const noEncontrado = () => NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })

/**
 * POST { classroomId, userId } — BS0b1 · «Copiar link para {nombre}». Devuelve el token UNA vez (la base guarda el hash).
 * Solo la docente dueña del grupo, y solo para un invitado de ese grupo: todo lo demás (no es docente, grupo ajeno, alumno con
 * Google, sin la migración 075) es el mismo 404.
 */
export async function POST(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return noEncontrado()
  const pedido = await leerPedido(req)
  if (!pedido) return NextResponse.json({ error: ERRORES_API.noPudimosLeerElPedido }, { status: 400 })
  try {
    const resultado = await crearLinkPersonal(docente.id, pedido.classroomId, pedido.userId)
    if (!resultado.ok) return noEncontrado()
    return NextResponse.json({ token: resultado.token, venceEl: resultado.venceEl.toISOString(), dias: DIAS_DEL_LINK_PERSONAL }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/links-personales', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}

/** DELETE { classroomId, userId } — apaga todos los links vigentes de ese alumno. */
export async function DELETE(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return noEncontrado()
  const pedido = await leerPedido(req)
  if (!pedido) return NextResponse.json({ error: ERRORES_API.noPudimosLeerElPedido }, { status: 400 })
  try {
    const revocados = await revocarLinksPersonales(docente.id, pedido.classroomId, pedido.userId)
    if (revocados === null) return noEncontrado()
    return NextResponse.json({ revocados })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/links-personales', operation: 'DELETE' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
