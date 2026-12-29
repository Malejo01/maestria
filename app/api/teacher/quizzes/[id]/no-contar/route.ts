import { NextResponse } from 'next/server'
import { leerDocente } from '@/lib/docente-de-quizzes'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { esIdDeLaBase } from '@/lib/id-valido'
import { fueRendida, marcarNoContar } from '@/lib/no-contar-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API, REVISION_DEL_CUESTIONARIO as RC } from '@/lib/textos'

/**
 * EQE5.2 (J10) · «No contar esta pregunta». GET: `{ rendida }`. POST `{ preguntaId, noContar }`: marca (o desmarca) la pregunta y
 * recalcula las notas. No es una edición: no hace copia, porque lo que cada alumno leyó no cambia.
 */
async function pedido(params: Promise<{ id: string }>) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) return { error: NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 }) }
  if (!teacher) return { error: NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEditarTareas }, { status: 403 }) }
  const quizId = Number((await params).id)
  if (!esIdDeLaBase(quizId)) return { error: NextResponse.json({ error: ERRORES_API.tareaNoValida }, { status: 400 }) }
  return { teacherId: teacher.id, quizId }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await pedido(params)
  if (p.error) return p.error
  try {
    return NextResponse.json({ rendida: await fueRendida(p.teacherId, p.quizId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]/no-contar', operation: 'GET' })
    return NextResponse.json({ error: RC.noContar.noSePudo }, { status: 500 })
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await pedido(params)
  if (p.error) return p.error
  try {
    const body = await leerCuerpoJson(req)
    if (!body || typeof body.preguntaId !== 'string' || typeof body.noContar !== 'boolean') return pedidoIlegible()
    const r = await marcarNoContar(p.teacherId, p.quizId, body.preguntaId, body.noContar)
    if (r.ok) return NextResponse.json({ questions: r.questions, recalculo: r.recalculo })
    if (r.motivo === 'no-encontrada') return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })
    if (r.motivo === 'ninguna-contaria') return NextResponse.json({ error: RC.noContar.ningunaContaria }, { status: 400 })
    return NextResponse.json({ error: RC.noContar.noSePudo }, { status: r.motivo === 'cambio' ? 409 : 400 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]/no-contar', operation: 'POST' })
    return NextResponse.json({ error: RC.noContar.noSePudo }, { status: 500 })
  }
}
