import { respuestaSinSesion } from '@/lib/sesion-vencida'
import { getViewer } from '@/lib/auth-session'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { guardAiCall } from '@/lib/ai-guard'
import { abrirTareaParaCorregir } from '@/lib/tarea-alumno-server'
import { liberarPista, registrarPista, tieneLa063, type PistaPedida } from '@/lib/pistas-en-tareas-server'
import { PISTA, ERRORES_API } from '@/lib/textos'
import { captureAiSchemaFailure, captureRouteFailure } from '@/lib/observability'
import { esIaNoDisponible, respuestaIaNoDisponibleParaAlumno } from '@/lib/ia-no-disponible'
import { registrarLlamadaDeVerificador, type AiSdkUsage } from '@/lib/ai-usage'
import { pistaPermitida, type ContextoDePista } from '@/lib/pista'
import { pensarPista } from '@/lib/pista-ia'
import type { Question } from '@/lib/types'
import { LARGOS_DEL_PEDIDO, gradoConocido, nivelConocido, opcionesDentroDelLimite, textoDentroDelLargo } from '@/lib/datos-del-pedido'

/**
 * Ronda X · X1 — POST { question, contexto, nivel, grado, materia }: una pista
 * para la pregunta en pantalla, antes de responder. Sólo en la práctica
 * (`pistaPermitida`), con tope diario propio (bucket `hint`). Si la IA no da
 * una pista que no regale la respuesta, 422.
 *
 * AS3 · En una tarea (`contexto.assignmentId`) no se confía en el cliente: el
 * servidor comprueba que el alumno es destinatario de esa tarea abierta, que no
 * es un diagnóstico y que la 063 corrió; trabaja con la pregunta guardada (la
 * del cliente no trae la respuesta) y registra la pista ANTES de pensarla: la
 * clave primaria de `pistas_en_tareas` deja una sola por pregunta e intento (si
 * ya hubo, 409). Si después la IA no la entrega, se devuelve el cupo. No toca la
 * nota ni la corrección.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { question?: Question; contexto?: ContextoDePista; nivel?: string; grado?: string; materia?: string; duenio?: unknown } | null
  const q = body?.question
  if (!q || typeof q.question !== 'string' || q.question.trim() === '' || typeof q.type !== 'string' || q.type === 'essay') {
    return Response.json({ error: ERRORES_API.noReconocemosLaPregunta }, { status: 400 })
  }
  // LS280: lo que viaja al modelo tiene tope aunque lo mande el cliente (en una tarea la pregunta se vuelve a leer de la
  // base, pero la materia no). Se corta antes de reservar la pista y de abrir la fila de uso.
  if (
    q.question.length > LARGOS_DEL_PEDIDO.enunciado ||
    JSON.stringify(q).length > LARGOS_DEL_PEDIDO.pregunta ||
    !opcionesDentroDelLimite((q as { options?: unknown }).options) ||
    !textoDentroDelLargo(body?.materia, LARGOS_DEL_PEDIDO.tema)
  ) {
    return Response.json({ error: ERRORES_API.noReconocemosLaPregunta }, { status: 400 })
  }
  // El nivel y el grado, sólo si son de verdad: lo demás se ignora (el modelo usa el nivel por defecto).
  const nivel = nivelConocido(body?.nivel)
  const grado = gradoConocido(body?.grado)
  const assignmentId = Number(body?.contexto?.assignmentId)
  const enTarea = Boolean(body?.contexto?.assignmentId)
  let pregunta: Question = q
  let pedida: PistaPedida | null = null
  let quien: { id: string; isGuest: boolean } | null = null

  if (enTarea) {
    if (!esIdDeLaBase(assignmentId)) return Response.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
    const viewer = await getViewer()
    if (!viewer) return respuestaSinSesion()
    // EQC6.1 · La pantalla de otra persona no le gasta la pista a quien está ahora.
    if (!(await esPantallaDeQuienPide(body?.duenio, viewer.id))) return Response.json({ error: ERRORES_API.entroOtraPersona, codigo: CODIGO_DE_OTRA_CUENTA }, { status: 409 })
    quien = { id: viewer.id, isGuest: Boolean(viewer.isGuest) }
    if (!(await tieneLa063())) return Response.json({ error: PISTA.sinPistasEnTareas, motivo: 'sin_pistas' }, { status: 403 })
    const tarea = await abrirTareaParaCorregir(viewer.id, assignmentId)
    if (!tarea.ok) return Response.json({ error: tarea.error }, { status: tarea.status })
    if (tarea.tipo === 'diagnostico') return Response.json({ error: PISTA.sinPistasEnTareas, motivo: 'sin_pistas' }, { status: 403 })
    const guardada = tarea.preguntas.find((p) => p.id === q.id)
    if (!guardada || guardada.type === 'essay') return Response.json({ error: ERRORES_API.preguntaDeOtraTarea }, { status: 404 })
    pregunta = guardada
    pedida = { userId: viewer.id, assignmentId, intentoClave: tarea.intentosUsados + 1, questionId: guardada.id }
    if (!(await registrarPista(pedida))) return Response.json({ error: PISTA.yaPedida }, { status: 409 })
  } else {
    // AS7a: la ruta es pública para el proxy (el invitado pide pista en las tareas); en la práctica sin
    // asignación hace falta una cuenta (como cuando lo exigía el proxy): sin ella no se gasta IA.
    const viewer = await getViewer()
    if (!viewer) return respuestaSinSesion()
    if (viewer.isGuest) return Response.json({ error: PISTA.sinSesion }, { status: 401 })
    quien = { id: viewer.id, isGuest: false }
    if (!pistaPermitida(body?.contexto ?? null)) return Response.json({ error: PISTA.sinPistasEnTareas, motivo: 'sin_pistas' }, { status: 403 })
  }

  const devolverElCupo = async () => {
    if (!pedida) return
    try {
      await liberarPista(pedida)
    } catch (error) {
      // Devolver el cupo es un favor al alumno: si falla, no tumba la respuesta (LS318: pero se avisa; el alumno se queda sin el cupo).
      captureRouteFailure(error, { endpoint: '/api/quiz/pista', operation: 'liberar_cupo' })
    }
  }

  const guard = await guardAiCall({ bucket: 'hint', nivel, uso: 'pista' })
  if (!guard.ok) {
    await devolverElCupo()
    return guard.response
  }

  let usage: AiSdkUsage | undefined
  let general = false
  // Los chequeos que corrieron con el verificador de claves se anotan aparte (`verificar_pregunta`, a su modelo y sin
  // descontar del tope), como en las demás rutas; `guard.finish` anota sólo lo de la pista.
  // Sólo los chequeos terminados: los abortados por el tope no se anotan. También se anotan si `pensarPista` lanza
  // (ya se pagaron), una sola vez.
  const apartados: { usage?: AiSdkUsage; modeloId: string }[] = []
  let anotados = false
  const anotarApartados = async () => {
    if (anotados || !quien) return
    anotados = true
    const id = quien
    await Promise.all(apartados.map((a) => registrarLlamadaDeVerificador({ userId: id.id, isGuest: id.isGuest, model: a.modeloId, ok: true, usage: a.usage })))
  }
  try {
    const pista = await pensarPista({
      question: pregunta, nivel, grado, materia: body?.materia,
      onUsage: (u) => (usage = u), alRespaldo: guard.alRespaldo, onMedida: (m) => (general = m.deterministica),
      onUsageChequeo: (u, modeloId, uso) => { if (uso === 'verificar_pregunta') apartados.push({ usage: u, modeloId }) },
      // CZ5b: el alumno recibe la pista general, pero el fallo de esquema se tiene que ver igual.
      onFalloDeObjeto: (error, finishReason) => captureAiSchemaFailure(error, { endpoint: '/api/quiz/pista', fallback: 'heuristic', nivel, uso: 'pista', finishReason }),
    })
    const resto = (campo: 'inputTokens' | 'outputTokens') => Math.max(0, (usage?.[campo] ?? 0) - apartados.reduce((n, a) => n + (a.usage?.[campo] ?? 0), 0))
    await guard.finish(usage && apartados.length ? { inputTokens: resto('inputTokens'), outputTokens: resto('outputTokens'), totalTokens: resto('inputTokens') + resto('outputTokens') } : usage)
    await anotarApartados()
    if (!pista) {
      await devolverElCupo()
      return Response.json({ error: ERRORES_API.paraEstaPreguntaNoHayUna }, { status: 422 })
    }
    return Response.json({ pista, general })
  } catch (error) {
    try {
      await anotarApartados()
    } catch (errorDeAnotar) {
      // Anotar es contabilidad: si falla, no tapa el error de fondo (LS318: se avisa aparte; el gasto del verificador queda sin anotar).
      captureRouteFailure(errorDeAnotar, { endpoint: '/api/quiz/pista', operation: 'anotar_apartados' })
    }
    await guard.fail()
    await devolverElCupo()
    captureAiSchemaFailure(error, { endpoint: '/api/quiz/pista', fallback: 'none', nivel, uso: 'pista' })
    // BA3: la IA no responde: la pista simplemente no aparece (sin error para el alumno).
    if (esIaNoDisponible(error)) return respuestaIaNoDisponibleParaAlumno()
    return Response.json({ error: ERRORES_API.noPudimosPensarUnaPistaProba }, { status: 500 })
  }
}
