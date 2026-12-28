import { respuestaSinSesion } from '@/lib/sesion-vencida'
import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { abrirTareaParaCorregir } from '@/lib/tarea-alumno-server'
import { corregirCortaLocal, corregirDeterminista, seleccionCompleta, seleccionRespondida, seleccionValida } from '@/lib/corregir-servidor'
import { fijarRevelada, guardarFeedback, leerRevelada, tieneLa057, type Revelada } from '@/lib/respuestas-reveladas-server'
import { gradoConocido, nivelConocido } from '@/lib/datos-del-pedido'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import type { Question } from '@/lib/types'
import { esTokenParcial, firmarVeredicto } from '@/lib/veredicto-corta'
import { PUNTAJE_PARCIAL } from '@/lib/answer-grading'
import { POST as corregirConIa } from '@/app/api/quiz/grade-short-answer/route'
import { ERRORES_API } from '@/lib/textos'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'
import { devolucionLocal } from '@/lib/short-answer-autograde'

export const dynamic = 'force-dynamic'

/**
 * POST /api/student/assignments/[id]/corregir — AL0.
 *
 * Cuerpo: `{ questionId, seleccion, nivel?, grado?, duenio? }`, donde `seleccion` es lo que
 * eligió el alumno sobre la pregunta que le entregó el GET de esta tarea.
 *
 * EQC6.1 · `duenio`: de quién es la pantalla. Si no es quien está ahora (en el mismo celular entró otra persona), 409 y no
 * se fija nada en su intento (salvo que ese `duenio` haya pasado a ser quien pide). Sin `duenio` (un cliente anterior), como siempre.
 *
 * 057: la primera selección de cada pregunta en cada intento queda fijada; una
 * segunda, distinta, recibe la misma corrección (y `seleccionFijada`). Sin la
 * 057 no se fija nada. Sin respuesta (null, vacío): 400.
 *
 * Responde, recién DESPUÉS de responder, `{ isCorrect, pregunta, feedback?,
 * veredicto?, gradingStatus? }` con la pregunta completa (respuesta correcta y
 * explicación). `isCorrect: null` es «no se pudo corregir» (ensayo, o la IA no
 * contestó).
 *
 * Nunca devuelve nada en un diagnóstico (la devolución es al final, y para el
 * alumno ni siquiera ahí): 409. Respeta la ventana, los intentos y a quién va
 * dirigida la tarea, igual que el GET.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer) return respuestaSinSesion()

  const { id } = await params
  const assignmentId = Number(id)
  if (!esIdDeLaBase(assignmentId)) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosEsaTareaDelGrupo }, { status: 400 })
  }

  const cuerpo = (await req.json().catch(() => null)) as { questionId?: unknown; seleccion?: unknown; nivel?: unknown; grado?: unknown; duenio?: unknown } | null
  if (!cuerpo || typeof cuerpo.questionId !== 'string') {
    return NextResponse.json({ error: ERRORES_API.faltaLaPregunta }, { status: 400 })
  }

  if (!(await esPantallaDeQuienPide(cuerpo.duenio, viewer.id))) {
    return NextResponse.json({ error: ERRORES_API.entroOtraPersona, codigo: CODIGO_DE_OTRA_CUENTA }, { status: 409 })
  }

  try {
    const tarea = await abrirTareaParaCorregir(viewer.id, assignmentId)
    if (!tarea.ok) return NextResponse.json({ error: tarea.error }, { status: tarea.status })

    // Un diagnóstico no devuelve nada mientras se rinde.
    if (tarea.tipo === 'diagnostico') {
      return NextResponse.json({ error: ERRORES_API.estaTareaNoDaDevolucionMientras }, { status: 409 })
    }

    const pregunta = tarea.preguntas.find((p) => p.id === cuerpo.questionId)
    if (!pregunta) return NextResponse.json({ error: ERRORES_API.preguntaDeOtraTarea }, { status: 404 })
    // Sin respuesta (null, hueco vacío, texto en blanco) no se corrige: sólo serviría para ver la clave.
    if (!seleccionValida(pregunta, cuerpo.seleccion) || !seleccionRespondida(cuerpo.seleccion)) {
      return NextResponse.json({ error: ERRORES_API.respondeLaPreguntaAntesDeVerificarla }, { status: 400 })
    }
    const enviada = cuerpo.seleccion
    const nivel = nivelConocido(cuerpo.nivel)
    const grado = gradoConocido(cuerpo.grado)

    // 057: la primera selección de cada pregunta, en cada intento, queda fijada.
    const fija = await tieneLa057()
    const clave = tarea.intentosUsados + 1
    if (fija) {
      const previa = await leerRevelada(viewer.id, assignmentId, pregunta.id, clave)
      if (previa) return NextResponse.json(respuestaDe(pregunta, previa))
    }

    const corregida = await corregirUna(pregunta, seleccionCompleta(pregunta, enviada), { userId: viewer.id, assignmentId, nivel, grado })
    if (corregida instanceof Response) return corregida

    const resultado: Revelada = { seleccion: enviada, isCorrect: corregida.isCorrect, veredicto: corregida.veredicto ?? null }
    // Si dos pedidos llegan juntos, vale el primero que se guardó.
    const fijada = fija ? await fijarRevelada(viewer.id, assignmentId, pregunta.id, clave, resultado) : resultado
    // `fijarRevelada` devuelve un objeto nuevo aun cuando esta selección fue la primera: se compara por contenido.
    const fueLaPrimera = !fija || (JSON.stringify(fijada.seleccion) === JSON.stringify(resultado.seleccion) && fijada.isCorrect === resultado.isCorrect)
    // BO3: el motivo de la IA queda guardado (sin la 070 no se guarda y no pasa nada).
    if (fija && fueLaPrimera && corregida.veredicto && corregida.feedback) await guardarFeedback(viewer.id, assignmentId, pregunta.id, clave, corregida.feedback)
    return NextResponse.json({ ...respuestaDe(pregunta, fijada), ...(fueLaPrimera && corregida.feedback ? { feedback: corregida.feedback } : {}) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/assignments/[id]/corregir', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCorregirLaRespuestaProba }, { status: 500 })
  }
}

/** Lo que se le devuelve al alumno de una pregunta ya corregida (la selección fijada incluida). */
function respuestaDe(pregunta: Question, r: Revelada) {
  return {
    isCorrect: r.isCorrect,
    ...(pregunta.type === 'essay' || r.isCorrect === null ? { gradingStatus: 'ungraded' as const } : {}),
    ...(r.veredicto ? { veredicto: r.veredicto } : {}),
    // EQE2.1: lo mismo que va a sumar al guardar.
    ...(r.veredicto && esTokenParcial(r.veredicto) ? { puntaje: PUNTAJE_PARCIAL } : {}),
    // La que quedó fijada, que puede no ser la que mandó ahora.
    seleccionFijada: r.seleccion,
    pregunta,
  }
}

/** Corrige con lo que corresponda al tipo. Devuelve una `Response` si la IA se cortó. */
async function corregirUna(
  pregunta: Question,
  seleccion: AnswerSelection,
  ctx: { userId: string; assignmentId: number; nivel?: string; grado?: string },
): Promise<{ isCorrect: boolean | null; feedback?: string; veredicto?: string } | Response> {
  if (pregunta.type === 'essay') return { isCorrect: null }

  if (pregunta.type === 'short_answer' && seleccion.type === 'short_answer') {
    const texto = seleccion.value
    const local = corregirCortaLocal(pregunta, texto)
    if (local.resuelta) {
      return { isCorrect: local.isCorrect === true, feedback: local.via ? devolucionLocal(local.via) : undefined }
    }
    // La IA corrige con las respuestas aceptadas de la base, no con las del cliente.
    const respuestaIa = await corregirConIa(
      new Request('http://interno/api/quiz/grade-short-answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: pregunta.question, acceptedAnswers: pregunta.acceptedAnswers, studentAnswer: texto, nivel: ctx.nivel, grado: ctx.grado }),
      }),
    )
    // Un corte (límite, presupuesto, falla) llega al motor tal cual: él decide qué decirle al alumno.
    if (!respuestaIa.ok) return respuestaIa
    const datos = (await respuestaIa.json().catch(() => null)) as { isCorrect?: unknown; feedback?: unknown; category?: unknown } | null
    if (typeof datos?.isCorrect !== 'boolean') return NextResponse.json({ error: ERRORES_API.noPudimosCorregirEstaRespuesta }, { status: 502 })
    return {
      isCorrect: datos.isCorrect,
      feedback: typeof datos.feedback === 'string' ? datos.feedback : undefined,
      veredicto: firmarVeredicto({ userId: ctx.userId, assignmentId: ctx.assignmentId, questionId: pregunta.id, texto }, datos.isCorrect, datos.category === 'Parcial'),
    }
  }

  return { isCorrect: corregirDeterminista(pregunta, seleccion) }
}
