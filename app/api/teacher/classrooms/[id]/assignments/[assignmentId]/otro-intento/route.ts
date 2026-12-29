import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { getOwnedClassroom, parseOptionalDate } from '@/lib/classrooms-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { cierreYaPasado } from '@/lib/fecha-de-cierre'
import { esIdDeLaBase } from '@/lib/id-valido'
import { darOtroIntento, type ResultadoDeOtroIntento } from '@/lib/intentos-de-mas-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API, FECHA_DE_LA_TAREA, OTRO_INTENTO as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const RECHAZOS: Record<Exclude<ResultadoDeOtroIntento, 'ok' | 'no-hace-falta'>, { error: string; status: number }> = {
  'sin-migracion': { error: T.noDisponible, status: 503 },
  'no-encontrada': { error: T.noEsDelCurso, status: 404 },
  'no-corresponde': { error: T.noCorresponde, status: 409 },
  'falta-hasta': { error: T.faltaHasta, status: 400 },
}

/** POST — EQE6.1 (J11) · Otro intento de esta tarea para un solo alumno del curso: `{ userId, hasta? }`. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEditarAsignaciones }, { status: 403 })

  const { id, assignmentId } = await params
  const classroomId = Number(id)
  const tareaId = Number(assignmentId)
  try {
    if (!esIdDeLaBase(classroomId) || !esIdDeLaBase(tareaId) || !(await getOwnedClassroom(classroomId, teacher.id))) {
      return NextResponse.json({ error: ERRORES_API.asignacionNoEncontrada }, { status: 404 })
    }
    const body = await leerCuerpoJson(req)
    if (!body || typeof body.userId !== 'string' || !body.userId || body.userId.length > 200) return pedidoIlegible()
    const hasta = parseOptionalDate(body.hasta)
    if (hasta === undefined && body.hasta !== undefined) return NextResponse.json({ error: ERRORES_API.laFechaLimiteNoEsValida }, { status: 400 })
    if (hasta && cierreYaPasado(hasta, null)) return NextResponse.json({ error: FECHA_DE_LA_TAREA.yaPaso }, { status: 400 })

    const resultado = await darOtroIntento(classroomId, tareaId, body.userId, hasta ? new Date(hasta) : null)
    if (resultado === 'ok' || resultado === 'no-hace-falta') return NextResponse.json({ ok: true })
    const { error, status } = RECHAZOS[resultado]
    return NextResponse.json({ error }, { status })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/classrooms/[id]/assignments/[assignmentId]/otro-intento', operation: 'POST' })
    return NextResponse.json({ error: T.noSePudo }, { status: 500 })
  }
}
