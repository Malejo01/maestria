import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { esIdDeLaBase } from '@/lib/id-valido'
import { descartarDuplicado, duplicadosDeLaDocente, unirMiembros } from '@/lib/links-personales-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const noEncontrado = () => NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })

/**
 * GET [?classroomId=] — BS0b2 · Los «{nombre} entró de nuevo: ¿es la misma persona?» de los grupos abiertos de la docente (o de
 * uno). Sin la migración 075, lista vacía. Quien no es docente, el mismo 404 que si la ruta no existiera.
 */
export async function GET(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return noEncontrado()
  const crudo = new URL(req.url).searchParams.get('classroomId')
  const classroomId = crudo === null ? undefined : Number(crudo)
  if (classroomId !== undefined && !esIdDeLaBase(classroomId)) return NextResponse.json({ duplicados: [] })
  try {
    return NextResponse.json({ duplicados: await duplicadosDeLaDocente(docente.id, classroomId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/duplicados', operation: 'GET' })
    // Ante la duda, no se muestra nada: el grupo funciona como siempre.
    return NextResponse.json({ duplicados: [] })
  }
}

/**
 * POST { accion: 'unir' | 'separar', classroomId, viejoMemberId, nuevoMemberId }.
 * «unir» pasa todo lo de la persona nueva a la vieja (una transacción); «separar» es «Son dos personas». Solo la docente dueña
 * del grupo: otra docente, un alumno, un invitado o un par que no es de este grupo reciben el mismo 404.
 */
export async function POST(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return noEncontrado()
  const cuerpo = (await req.json().catch(() => null)) as { accion?: unknown; classroomId?: unknown; viejoMemberId?: unknown; nuevoMemberId?: unknown } | null
  const classroomId = Number(cuerpo?.classroomId)
  const viejo = Number(cuerpo?.viejoMemberId)
  const nuevo = Number(cuerpo?.nuevoMemberId)
  if ((cuerpo?.accion !== 'unir' && cuerpo?.accion !== 'separar') || !esIdDeLaBase(classroomId) || !esIdDeLaBase(viejo) || !esIdDeLaBase(nuevo)) {
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerElPedido }, { status: 400 })
  }
  try {
    const resultado = cuerpo.accion === 'unir' ? await unirMiembros(docente.id, classroomId, viejo, nuevo) : await descartarDuplicado(docente.id, classroomId, viejo, nuevo)
    if (resultado !== 'ok') return noEncontrado()
    return NextResponse.json({ ok: true, accion: cuerpo.accion })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/duplicados', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
