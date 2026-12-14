import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { fijarPracticaDeInvitados, practicaDeInvitadosDelGrupo } from '@/lib/practica-invitado-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

// LS298c: un id que no entra en un int4 no puede existir; se corta acá en vez de dar 500 desde la base.
function idDe(raw: string): number | null {
  const n = Number(raw)
  return esIdDeLaBase(n) ? n : null
}

/**
 * GET — AG8: si la práctica de invitados de este grupo está prendida.
 * `disponible: false` sin la migración 055: la interfaz no muestra la opción
 * y la práctica de invitados sigue prendida (la válvula).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const classroomId = idDe((await params).id)
  if (!classroomId) return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupo }, { status: 400 })

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    const activa = await practicaDeInvitadosDelGrupo(classroomId)
    return NextResponse.json({ disponible: activa !== null, activa: activa !== false })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/practica-invitados', operation: 'GET' })
    // Ante la duda, la opción no aparece y la práctica sigue como estaba.
    return NextResponse.json({ disponible: false, activa: true })
  }
}

/** PATCH { activa: boolean } — prende o apaga la práctica de invitados de un grupo propio. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const classroomId = idDe((await params).id)
  if (!classroomId) return NextResponse.json({ error: ERRORES_API.noReconocemosElGrupo }, { status: 400 })

  const cuerpo = (await req.json().catch(() => null)) as { activa?: unknown } | null
  if (typeof cuerpo?.activa !== 'boolean') return NextResponse.json({ error: ERRORES_API.faltaDecirSiQuedaPrendidaO }, { status: 400 })

  try {
    const grupo = await getOwnedClassroom(classroomId, teacher.id)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.grupoNoEncontrado }, { status: 404 })
    const hecho = await fijarPracticaDeInvitados(classroomId, teacher.id, cuerpo.activa)
    if (!hecho) return NextResponse.json({ error: ERRORES_API.estaOpcionTodaviaNoEstaDisponible }, { status: 409 })
    return NextResponse.json({ activa: cuerpo.activa })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/practica-invitados', operation: 'PATCH' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
