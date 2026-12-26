import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { abrirTareaParaCorregir } from '@/lib/tarea-alumno-server'
import { guardarLatido, latidoPermitido, tieneLa060 } from '@/lib/en-vivo-server'
import { seleccionAcotada } from '@/lib/en-vivo'
import { seleccionRespondida, seleccionValida } from '@/lib/corregir-servidor'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/student/en-vivo — AO1: el latido del alumno mientras rinde.
 *
 * Cuerpo: `{ assignmentId, questionId, evento: 'abre' | 'responde', seleccion? }`.
 * `abre` cuando le aparece una pregunta; `responde` al contestarla (con lo que
 * eligió, sobre la pregunta que él ve). Sólo sobre SU intento: se valida con la
 * misma regla que abrir la tarea (es del aula, es para él, la ventana está
 * abierta y le quedan intentos). No devuelve nada del contenido: ni la clave ni
 * datos de otros alumnos; sólo 204.
 *
 * El límite de 40 por minuto es por instancia (en memoria): frena un bucle, no es un
 * control duro. La respuesta se guarda acotada (type/value/texto, hasta ~8 KB).
 *
 * Sin la 060 no guarda nada y responde 204: el alumno no nota la diferencia.
 */
export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.entraAlGrupoParaResolver }, { status: 401 })

  const cuerpo = (await req.json().catch(() => null)) as { assignmentId?: unknown; questionId?: unknown; evento?: unknown; seleccion?: unknown; duenio?: unknown } | null
  const assignmentId = Number(cuerpo?.assignmentId)
  if (!cuerpo || !esIdDeLaBase(assignmentId) || typeof cuerpo.questionId !== 'string' || (cuerpo.evento !== 'abre' && cuerpo.evento !== 'responde')) {
    return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  }

  // EQC6.1 · Desde la pantalla de otra persona no se anota nada a nombre de quien está ahora.
  if (!(await esPantallaDeQuienPide(cuerpo.duenio, viewer.id))) return NextResponse.json({ error: ERRORES_API.entroOtraPersona, codigo: CODIGO_DE_OTRA_CUENTA }, { status: 409 })

  if (!latidoPermitido(viewer.id)) return NextResponse.json({ error: ERRORES_API.esperaUnMomentoAntesDeVolver }, { status: 429 })

  try {
    if (!(await tieneLa060())) return new Response(null, { status: 204 })

    const tarea = await abrirTareaParaCorregir(viewer.id, assignmentId)
    if (!tarea.ok) return NextResponse.json({ error: tarea.error }, { status: tarea.status })

    const pregunta = tarea.preguntas.find((p) => p.id === cuerpo.questionId)
    if (!pregunta) return NextResponse.json({ error: ERRORES_API.preguntaDeOtraTarea }, { status: 404 })

    if (cuerpo.evento === 'responde' && (!seleccionValida(pregunta, cuerpo.seleccion) || !seleccionRespondida(cuerpo.seleccion))) {
      return NextResponse.json({ error: ERRORES_API.faltaLaRespuesta }, { status: 400 })
    }

    let respuesta: ReturnType<typeof seleccionAcotada> | undefined
    if (cuerpo.evento === 'responde') {
      respuesta = seleccionAcotada(cuerpo.seleccion)
      if (!respuesta) return NextResponse.json({ error: ERRORES_API.laRespuestaEsDemasiadoLarga }, { status: 400 })
    }

    await guardarLatido({
      userId: viewer.id,
      assignmentId,
      intentoClave: tarea.intentosUsados + 1,
      questionId: pregunta.id,
      evento: cuerpo.evento,
      respuesta,
    })
    return new Response(null, { status: 204 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/en-vivo', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosAvisarProbaDeNuevo }, { status: 500 })
  }
}
