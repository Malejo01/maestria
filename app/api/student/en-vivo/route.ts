import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { abrirTareaParaCorregir } from '@/lib/tarea-alumno-server'
import { guardarLatido, latidoPermitido, tieneLa060 } from '@/lib/en-vivo-server'
import { seleccionAcotada } from '@/lib/en-vivo'
import { seleccionRespondida, seleccionValida } from '@/lib/corregir-servidor'
import { captureRouteFailure } from '@/lib/observability'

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
  if (!viewer) return NextResponse.json({ error: 'Entrá al aula con tu código para resolver el cuestionario.' }, { status: 401 })

  const cuerpo = (await req.json().catch(() => null)) as { assignmentId?: unknown; questionId?: unknown; evento?: unknown; seleccion?: unknown } | null
  const assignmentId = Number(cuerpo?.assignmentId)
  if (!cuerpo || !esIdDeLaBase(assignmentId) || typeof cuerpo.questionId !== 'string' || (cuerpo.evento !== 'abre' && cuerpo.evento !== 'responde')) {
    return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  }

  if (!latidoPermitido(viewer.id)) return NextResponse.json({ error: 'Esperá un momento antes de volver a avisar.' }, { status: 429 })

  try {
    if (!(await tieneLa060())) return new Response(null, { status: 204 })

    const tarea = await abrirTareaParaCorregir(viewer.id, assignmentId)
    if (!tarea.ok) return NextResponse.json({ error: tarea.error }, { status: tarea.status })

    const pregunta = tarea.preguntas.find((p) => p.id === cuerpo.questionId)
    if (!pregunta) return NextResponse.json({ error: 'Esa pregunta no es de este cuestionario.' }, { status: 404 })

    if (cuerpo.evento === 'responde' && (!seleccionValida(pregunta, cuerpo.seleccion) || !seleccionRespondida(cuerpo.seleccion))) {
      return NextResponse.json({ error: 'Falta la respuesta' }, { status: 400 })
    }

    let respuesta: ReturnType<typeof seleccionAcotada> | undefined
    if (cuerpo.evento === 'responde') {
      respuesta = seleccionAcotada(cuerpo.seleccion)
      if (!respuesta) return NextResponse.json({ error: 'La respuesta es demasiado larga' }, { status: 400 })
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
    return NextResponse.json({ error: 'No pudimos avisar. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
