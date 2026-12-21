/**
 * Frontera HTTP de la generación de cuestionarios.
 *
 * El núcleo vive en lib/quiz-generation.ts. Acá queda sólo lo que es de la
 * ruta: normalizar el cuerpo, pasar por el guard de IA (identidad, presupuesto,
 * rate limit), sumar el consumo real de todas las tandas en una sola fila de
 * `ai_usage_log`, y traducir el resultado a un status.
 *
 * El orden importa y es el de siempre: primero el 400 por cuerpo inválido —que
 * no gasta nada—, después el guard con el nivel ya resuelto para que el mensaje
 * de corte le hable distinto a un chico de primaria que a un terciario, y recién
 * ahí la generación.
 */
import { guardAiCall } from '@/lib/ai-guard'
import { esIdDeLaBase } from '@/lib/id-valido'
import { materiaVisibleParaElViewer, preguntasAEvitar } from '@/lib/valoraciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { CODIGO_IA_NO_DISPONIBLE, cuerpoIaNoDisponible, esIaNoDisponible } from '@/lib/ia-no-disponible'
import { IA_NO_DISPONIBLE, ERRORES_API } from '@/lib/textos'
import { registrarLlamadaDeVerificador, sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { idModeloPara, modeloPara, verificadorApagado } from '@/lib/modelos-ia'
import { generateQuiz, resolveQuizRequest } from '@/lib/quiz-generation'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import { perfilSinRomper } from '@/lib/fichas-server'
import { getViewer } from '@/lib/auth-session'
import { paramsDePracticaExtra } from '@/lib/practica-extra-server'
import type { QuizRequestParams } from '@/lib/quiz-generation'
import { accesoParaGenerar, registrarUso } from '@/lib/autodidacta-server'
import { firmarCobro } from '@/lib/cobro-del-diagnostico-server'
import { grupoDeLaMateriaDelPortal, viewerParaMateriaDe } from '@/lib/portal-materia-server'
import { puedeGenerar, type TipoDeResultado } from '@/lib/autodidacta'
import { AUTODIDACTA, PRACTICA_SIN_CUENTA, PRACTICA_TEMAS, PROGRAMA_PENDIENTE } from '@/lib/textos'
import { sql } from '@/lib/db'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { acotarPedidoDelInvitado, MAXIMO_DE_PREGUNTAS_DEL_PORTAL, mensajeDeRechazo, permisoDePracticaDelInvitado } from '@/lib/practica-invitado'
import { gruposDelInvitado } from '@/lib/practica-invitado-server'
import { temasPedidosAbiertos } from '@/lib/practica-temas'
import { temasAbiertosParaElAlumno } from '@/lib/practica-temas-server'
import { codificarEvento, pideStream, TIPO_NDJSON, type EventoDeGeneracion } from '@/lib/stream-generacion'
import { avisosVigentes, frasesDeAvisos } from '@/lib/tipos-garantizados'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import { TIPOS_PEDIDOS } from '@/lib/textos'
import type { Question } from '@/lib/types'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'

export async function POST(req: Request) {
  const body = await leerCuerpoJson(req)
  if (!body) return pedidoIlegible({ questions: [] })

  // P4: la práctica extra de una tarea. La configuración NO sale del cuerpo:
  // se lee de la tarea en el servidor, y la IA se le cobra al docente.
  const practicaExtraId = Number((body as { practicaExtraId?: unknown } | null)?.practicaExtraId)
  if (esIdDeLaBase(practicaExtraId)) return generarPracticaExtra(practicaExtraId, req.signal)

  const resolved = resolveQuizRequest(body)

  if (!resolved.ok) {
    return Response.json({ questions: [], error: resolved.error }, { status: 400 })
  }

  let params = resolved.params

  // AE3: una materia que todavía no tiene programa no genera nada. Se lee del
  // programa, no del cuerpo (el cliente puede mandar unidades que no existen).
  if (params.teacherProgramId) {
    // Sin nombre de materia en el mensaje: esta ruta no verifica el dueño y el
    // nombre de un programa ajeno no se filtra. Si la lectura falla, se sigue.
    let pendiente = false
    try {
      const filas = (await sql`SELECT units FROM teacher_programs WHERE id = ${params.teacherProgramId} LIMIT 1`) as { units: unknown }[]
      pendiente = Boolean(filas[0]) && aulaSinPrograma(filas[0].units)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'programa_pendiente' })
    }
    if (pendiente) {
      return Response.json({ questions: [], error: PROGRAMA_PENDIENTE.bloqueo.sinNombre }, { status: 400 })
    }
  }

  // Un docente con el plan vencido no genera (lib/planes.ts). A los alumnos no
  // se los toca: no se castiga al alumno por algo del docente.
  const viewer = await getViewer()

  // AG8: un invitado sólo practica el temario de un grupo suyo, y sólo si el
  // docente no apagó la práctica de invitados. Se decide ANTES del guard: un
  // pedido rechazado no gasta nada ni cuenta contra el tope de 3 por día.
  // BV5 · Un invitado dueño de una materia del portal: su «grupo» es esa materia (una sola consulta), no los de un aula.
  const portalDelInvitado = viewer?.isGuest && params.teacherProgramId ? await viewerParaMateriaDe(viewer, params.teacherProgramId) : null
  if (viewer?.isGuest) {
    let permiso: ReturnType<typeof permisoDePracticaDelInvitado>
    try {
      const grupoDelPortal = portalDelInvitado && params.teacherProgramId ? await grupoDeLaMateriaDelPortal(viewer.id, params.teacherProgramId) : null
      permiso = permisoDePracticaDelInvitado(
        { teacherProgramId: params.teacherProgramId, topics: params.topics },
        grupoDelPortal ? [grupoDelPortal] : await gruposDelInvitado(viewer.id),
      )
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'practica_invitado' })
      return Response.json({ questions: [], error: PRACTICA_SIN_CUENTA.invitado.noSePudoRevisar }, { status: 503 })
    }
    if (!permiso.permitida) {
      return Response.json({ questions: [], error: mensajeDeRechazo(permiso.motivo), rechazadaPorGrupo: permiso.motivo }, { status: 403 })
    }
    // Materia, temas y unidades salen del programa del grupo; el texto libre del navegador no llega al prompt.
    params = acotarPedidoDelInvitado(params, permiso, portalDelInvitado?.portal != null ? MAXIMO_DE_PREGUNTAS_DEL_PORTAL : undefined)
  }

  // AK1: un alumno con cuenta practica sólo los temas que su docente abrió.
  // Sólo vale para el pedido de la práctica del grupo (`origen: 'practica-grupo'`,
  // lo manda SubjectContent dentro de un grupo): «otro cuestionario», «a reforzar»
  // y el resto de los flujos que ya existían siguen como antes. Es un límite
  // pedagógico, no de gasto (el gasto lo ve el guard). Sin la 056, o con todo el
  // temario abierto, no cambia nada. Si la lectura falla se sigue.
  const esPracticaDelGrupo = (body as { origen?: unknown } | null)?.origen === 'practica-grupo'
  if (esPracticaDelGrupo && viewer && !viewer.isGuest && viewer.role !== 'DOCENTE' && params.teacherProgramId) {
    let abiertos: string[] | null = null
    try {
      abiertos = await temasAbiertosParaElAlumno(viewer.id, params.teacherProgramId)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'temas_abiertos' })
    }
    if (!temasPedidosAbiertos(params.topics, abiertos)) {
      return Response.json({ questions: [], error: PRACTICA_TEMAS.alumno.rechazo, rechazadaPorGrupo: 'tema_cerrado' }, { status: 403 })
    }
  }

  if (viewer && !viewer.isGuest && viewer.role === 'DOCENTE') {
    const bloqueo = await bloqueoParaGenerar(viewer.id, viewer.email, { questions: [] }, { cuestionario: true })
    if (bloqueo) return bloqueo
    // J3: si genera para una materia suya, lo pedagógico de las fichas de los
    // alumnos de ese grupo entra al prompt. Se carga acá, nunca del cuerpo.
    if (params.teacherProgramId) {
      params.perfilAlumnos = await perfilSinRomper(viewer.id, params.teacherProgramId)
    }
  }
  // O8: los pulgares abajo del docente en esa materia ("Evitá esto"), también
  // para la práctica de sus alumnos en el grupo. Nunca lanza.
  // BL1: solo con una materia propia o de un grupo propio; con la de otra persona, sin esa sección.
  if (params.teacherProgramId && viewer && (await materiaVisibleParaElViewer(viewer.id, params.teacherProgramId))) {
    params.evitar = await preguntasAEvitar(params.teacherProgramId)
  }

  // E2: la materia personal del modo autodidacta. Sólo la usa su dueño, con lo
  // gratis (diagnóstico y dos prácticas) o con el pase; y la IA va a su propio
  // tope ('autodidacta'), con el gasto anotado por alumno.
  let autodidacta: { userId: string; programId: number; tipo: TipoDeResultado } | null = null
  if (params.teacherProgramId) {
    // BV5 · Un invitado que es dueño de una materia del portal genera sin pase y sin el 402; con cualquier otra materia personal sigue el 403.
    const delPortal = portalDelInvitado?.portal != null
    const acceso = await accesoParaGenerar(viewer && (!viewer.isGuest || delPortal) ? viewer.id : '', params.teacherProgramId)
    if (acceso.personal) {
      if (acceso.ajena || !viewer || (viewer.isGuest && !delPortal)) return Response.json({ questions: [], error: AUTODIDACTA.materiaAjena }, { status: 403 })
      const pedido = (body as { autodidactaTipo?: unknown } | null)?.autodidactaTipo
      // BV5 · El invitado del portal solo practica o hace el diagnóstico: el simulacro es de quien tiene el pase.
      const tipo: TipoDeResultado = pedido === 'diagnostico' || (pedido === 'simulacro' && !delPortal) ? pedido : 'practica'
      if (!delPortal && !puedeGenerar(acceso.acceso, tipo)) {
        return Response.json({ questions: [], error: AUTODIDACTA.paseNecesario, pase: true }, { status: 402 })
      }
      autodidacta = { userId: viewer.id, programId: params.teacherProgramId, tipo }
    }
  }

  // Recién acá, con el nivel ya resuelto, para que el mensaje de corte le hable
  // a un chico de primaria distinto que a un estudiante de terciario. Todo lo
  // anterior es parseo del body: no cuesta tokens.
  const guard = await guardAiCall({
    bucket: autodidacta ? 'autodidacta' : 'quiz_generation',
    uso: 'generar_cuestionario',
    nivel: params.nivel,
    errorBody: () => ({ questions: [] }),
  })
  if (!guard.ok) return guard.response

  // Una request puede disparar hasta tres tandas (y el modo mixto, dos series
  // de tres). El límite cuenta la request; el costo tiene que sumarlas todas.
  const usageParts: (AiSdkUsage | undefined)[] = []
  const collectUsage = (usage: AiSdkUsage | undefined) => {
    usageParts.push(usage)
  }

  // Y1: cuántas preguntas devolvió el modelo y cuántas descartaron los validadores.
  const cuentas = { crudas: 0, descartadas: 0 }
  const observar = {
    tanda: (ps: readonly unknown[]) => {
      cuentas.crudas += ps.length
    },
    descarte: () => {
      cuentas.descartadas++
    },
  }

  // AM1: con `Accept: application/x-ndjson` la respuesta es un stream (lib/stream-generacion.ts).
  // Todo lo de arriba (400/402/403/409 y el guard) ya respondió JSON como siempre.
  if (pideStream(req.headers)) {
    return respuestaEnVivo({ params, guard, collectUsage, observar, usageParts, cuentas, autodidacta, signal: req.signal })
  }

  // BE1: al alumno (y al invitado) la práctica le llega con las claves verificadas, igual que las tareas.
  const anotacionesDelVerificador: Promise<void>[] = []
  try {
    // Las filas del verificador se esperan siempre, también si generateQuiz lanza (finally).
    const result = await generateQuiz(
      params,
      collectUsage,
      observar,
      verificaParaElAlumno(guard.viewer)
        ? { alRespaldo: guard.alRespaldo, signal: req.signal, ...conVerificadorDelAlumno(guard.viewer, anotacionesDelVerificador) }
        : { alRespaldo: guard.alRespaldo },
    ).finally(() => Promise.allSettled(anotacionesDelVerificador))
    await guard.anotarGeneracion?.(cuentas)

    if (!result.ok) {
      // Los tokens ya se gastaron aunque el resultado no sirva: se cierra la
      // fila con lo consumido, no se descarta.
      await guard.finish(sumUsage(...usageParts))
      return Response.json({ questions: [], error: result.message }, { status: 409 })
    }

    await guard.finish(sumUsage(...usageParts))
    // CQ1 (D2): el diagnóstico NO se anota al generar: se firma un cobro y se descuenta al responder la primera pregunta
    // (`/api/autodidacta/[id]/uso`, o `resultados`). Práctica y simulacro siguen contando al generar, como siempre.
    let cobro: Awaited<ReturnType<typeof firmarCobro>> | null = null
    if (autodidacta?.tipo === 'diagnostico') cobro = await firmarCobro(autodidacta.userId, autodidacta.programId)
    else if (autodidacta) await registrarUso(autodidacta.userId, autodidacta.programId, autodidacta.tipo)
    // U1: los tipos pedidos que no salieron, con el porqué (la interfaz avisa).
    return Response.json({
      questions: result.questions,
      ...(result.avisosDeTipos ? { avisosDeTipos: result.avisosDeTipos } : {}),
      ...(cobro ? { cobro } : {}),
    })
  } catch (error) {
    // La fila queda en 'error' y sigue contando: si Gemini alcanzó a responder
    // antes de romperse, ese consumo ya se facturó (LS414: y queda anotado).
    await guard.fail(sumUsage(...usageParts))

    captureRouteFailure(error, {
      endpoint: '/api/generate-quiz',
      status: 500,
      operation: 'generate_quiz',
      uso: 'generar_cuestionario',
    })

    // BA3: la IA no responde (los dos proveedores). El docente ve el mensaje con el banco; el alumno, sin mención al banco.
    if (esIaNoDisponible(error)) {
      return Response.json({ questions: [], ...cuerpoIaNoDisponible({ banco: guard.viewer.role === 'DOCENTE' }) }, { status: 503, headers: { 'Retry-After': '120' } })
    }

    const err = error instanceof Error ? error : new Error(String(error))
    console.error('[POST] Final error:', {
      message: err.message,
      name: err.name,
      cause: err.cause,
      stack: err.stack?.substring(0, 500)
    })

    // This used to answer 200 with buildLocalFallbackQuestions() — template
    // items like "Sobre <tema>, selecciona la afirmación correcta." with four
    // generic options. Callers only look at `questions`, so a failed AI call
    // reached students as a real quiz: every question identical, every answer
    // meaningless, and no sign anything had gone wrong. Failing loudly is the
    // lesser harm; both the practicar page and subject-content already show a
    // "no pudimos generar, intentá de nuevo" message on a non-OK response.
    return Response.json(
      {
        questions: [],
        error: ERRORES_API.laIaNoPudoGenerarEl,
      },
      { status: 502 }
    )
  }
}

/**
 * AM1 · La generación en streaming: una línea JSON por evento (contrato en
 * lib/stream-generacion.ts). Los lotes corren en paralelo y cada pregunta sale
 * apenas queda validada. El uso de IA se cierra igual que en la respuesta de
 * siempre: una sola fila con lo sumado de todos los lotes.
 */
function respuestaEnVivo(ctx: {
  params: QuizRequestParams
  guard: Extract<Awaited<ReturnType<typeof guardAiCall>>, { ok: true }>
  collectUsage: (usage: AiSdkUsage | undefined) => void
  observar: Parameters<typeof generateQuiz>[2]
  usageParts: (AiSdkUsage | undefined)[]
  cuentas: { crudas: number; descartadas: number }
  autodidacta: { userId: string; programId: number; tipo: TipoDeResultado } | null
  /** El pedido del navegador: si se va, no se piden más lotes. */
  signal?: AbortSignal
}) {
  const { params, guard, usageParts, cuentas, autodidacta } = ctx
  const corte = new AbortController()
  ctx.signal?.addEventListener('abort', () => corte.abort(), { once: true })
  const codificador = new TextEncoder()
  let cerrado = false

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enviar = (evento: EventoDeGeneracion) => {
        if (cerrado) return
        try {
          controller.enqueue(codificador.encode(codificarEvento(evento)))
        } catch {
          // El navegador cortó: se sigue hasta cerrar el uso, sin escribir más.
          cerrado = true
        }
      }
      let recibidas = 0
      // finish ya se llamó (bien o mal): el catch no cierra la fila dos veces.
      let finishIntentado = false
      let finishOk = false
      // CQ1 (D2): el diagnóstico lleva el cobro firmado en `inicio`; el cliente lo usa recién con la primera respuesta.
      const cobro = autodidacta?.tipo === 'diagnostico' ? await firmarCobro(autodidacta.userId, autodidacta.programId) : null
      enviar({ tipo: 'inicio', total: params.questionCount, ...(cobro ? { cobro } : {}) })
      // AS0: cada llamada del verificador queda anotada (uso `verificar_pregunta`); se espera antes de cerrar.
      const anotaciones: Promise<void>[] = []
      // CC1: el uso de la práctica y del simulacro de «Me preparo solo» se cuenta UNA vez, al salir la primera pregunta (ya se entregó algo). Si el stream
      // se corta después, igual quedó contado; si no salió ninguna, no se cuenta. Al final no se vuelve a registrar.
      let usoAnotado: Promise<void> | null = null
      const modeloDelVerificador = idModeloPara('verificar_pregunta')
      try {
        const result = await generateQuiz(params, ctx.collectUsage, ctx.observar, {
          alRespaldo: guard.alRespaldo,
          signal: corte.signal,
          verificador: {
            // BE1: el alumno nunca ve una pregunta «sin verificar»: se reemplaza o se descarta.
            ...(verificaParaElAlumno(guard.viewer) ? { soloVerificadas: true } : {}),
            alUso: ({ ok, usage }) => {
              anotaciones.push(registrarLlamadaDeVerificador({ userId: guard.viewer.id, isGuest: guard.viewer.isGuest, model: modeloDelVerificador, ok, usage }))
            },
          },
          enVivo: {
            alPregunta: ({ id, indice, pregunta, sinVerificar }) => {
              recibidas++
              // CQ1: el diagnóstico no se anota acá (se cobra al responder).
              if (autodidacta && autodidacta.tipo !== 'diagnostico' && !usoAnotado) {
                const { userId, programId, tipo } = autodidacta
                // Un fallo al anotar no rompe el stream: se reintenta una vez y, si sigue, se captura (sin datos del alumno) y se cierra con `fin`.
                usoAnotado = registrarUso(userId, programId, tipo)
                  .catch(() => registrarUso(userId, programId, tipo))
                  .catch((error) => captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'registrar_uso_stream' }))
              }
              enviar({ tipo: 'pregunta', id, indice, pregunta: pregunta as unknown as Question, ...(sinVerificar ? { sinVerificar: true } : {}) })
            },
            alAviso: (mensaje) => enviar({ tipo: 'aviso', mensaje }),
          },
        })
        await guard.anotarGeneracion?.(cuentas)
        finishIntentado = true
        await guard.finish(sumUsage(...usageParts))
        finishOk = true
        if (!result.ok) {
          enviar({ tipo: 'error', mensaje: result.message, status: 409 })
        } else {
          if (usoAnotado) await usoAnotado
          const frases = frasesDeAvisos(avisosVigentes(result.avisosDeTipos ?? [], result.questions), (t) => ETIQUETA_DE_TIPO[t], TIPOS_PEDIDOS)
          for (const mensaje of frases) enviar({ tipo: 'aviso', mensaje })
          enviar({ tipo: 'fin', recibidas, faltan: result.faltan ?? Math.max(0, params.questionCount - recibidas) })
        }
      } catch (error) {
        if (!finishOk) {
          // Si se gastó algo antes de romperse, se cierra con lo gastado; si no, la fila queda fallida.
          if (!finishIntentado && usageParts.some(Boolean)) {
            try {
              await guard.finish(sumUsage(...usageParts))
            } catch {
              await guard.fail()
            }
          } else {
            await guard.fail()
          }
        }
        captureRouteFailure(error, { endpoint: '/api/generate-quiz', status: esIaNoDisponible(error) ? 503 : 500, operation: 'generate_quiz_stream', uso: 'generar_cuestionario' })
        // BA3: la IA no responde: el evento lleva el código y el docente ve el banco como alternativa.
        if (esIaNoDisponible(error)) enviar({ tipo: 'error', mensaje: cuerpoIaNoDisponible({ banco: guard.viewer.role === 'DOCENTE' }).error, status: 503, codigo: CODIGO_IA_NO_DISPONIBLE })
        else enviar({ tipo: 'error', mensaje: 'La IA no pudo generar el cuestionario en este momento. Volvé a intentarlo en unos instantes.', status: 502 })
      } finally {
        // AS0: las filas del verificador se anotan aunque `generateQuiz` haya lanzado.
        await Promise.allSettled([...anotaciones, ...(usoAnotado ? [usoAnotado] : [])])
        cerrado = true
        try {
          controller.close()
        } catch {
          // Ya estaba cerrado.
        }
      }
    },
    cancel() {
      cerrado = true
      corte.abort()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': `${TIPO_NDJSON}; charset=utf-8`,
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}

/**
 * P4 · Las preguntas de una práctica extra ya reservada (POST
 * /api/student/practica-extra). Sólo para quien la reservó; los parámetros
 * salen de la tarea; el límite de IA es el del docente de la tarea.
 */
async function generarPracticaExtra(practicaExtraId: number, signal?: AbortSignal) {
  const viewer = await getViewer()
  if (!viewer) return Response.json({ questions: [], error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const practica = await paramsDePracticaExtra(viewer.id, practicaExtraId)
  if (!practica) return Response.json({ questions: [], error: ERRORES_API.estaPracticaYaNoEstaDisponible }, { status: 404 })
  const params: QuizRequestParams = { ...practica.params, evitar: await preguntasAEvitar(practica.params.teacherProgramId!) }
  const guard = await guardAiCall({
    bucket: 'quiz_generation',
    uso: 'generar_cuestionario',
    nivel: params.nivel,
    cobrarA: practica.docente,
    errorBody: () => ({ questions: [] }),
  })
  if (!guard.ok) return guard.response
  const usageParts: (AiSdkUsage | undefined)[] = []
  const cuentas = { crudas: 0, descartadas: 0 }
  // BE1: la práctica extra también sale con las claves verificadas. La IA se le cobra al docente, pero la
  // llamada del verificador se anota a quien practica (el alumno), como en el resto de la práctica.
  const anotacionesDelVerificador: Promise<void>[] = []
  try {
    const result = await generateQuiz(params, (usage) => usageParts.push(usage), {
      tanda: (ps) => {
        cuentas.crudas += ps.length
      },
      descarte: () => {
        cuentas.descartadas++
      },
    }, { alRespaldo: guard.alRespaldo, ...(verificaParaElAlumno(viewer) ? { signal, ...conVerificadorDelAlumno(viewer, anotacionesDelVerificador) } : {}) }).finally(() => Promise.allSettled(anotacionesDelVerificador))
    await guard.anotarGeneracion?.(cuentas)
    await guard.finish(sumUsage(...usageParts))
    if (!result.ok) return Response.json({ questions: [], error: result.message }, { status: 409 })
    return Response.json({ questions: result.questions })
  } catch (error) {
    await guard.fail(sumUsage(...usageParts))
    captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'practicaExtra', uso: 'generar_cuestionario' })
    if (esIaNoDisponible(error)) return Response.json({ questions: [], error: IA_NO_DISPONIBLE.alumno, codigo: CODIGO_IA_NO_DISPONIBLE }, { status: 503, headers: { 'Retry-After': '120' } })
    return Response.json(
      { questions: [], error: ERRORES_API.laIaNoPudoGenerarEl },
      { status: 502 },
    )
  }
}

/** BE1: ¿esta práctica pasa por el verificador de claves con el criterio del alumno? Todo el que no es docente. */
function verificaParaElAlumno(viewer: { role?: string | null } | undefined): boolean {
  if (!viewer || viewer.role === 'DOCENTE' || verificadorApagado()) return false
  // Si el modelo del verificador no se puede armar, el camino secuencial de siempre: nunca el paralelo sin verificar.
  try {
    modeloPara('verificar_pregunta')
    return true
  } catch {
    return false
  }
}

/**
 * BE1 · Las opciones de `generateQuiz` para la respuesta JSON del alumno: la generación en paralelo (que es la que
 * verifica) sin emitir nada hacia afuera, el verificador con `soloVerificadas` (nunca sale una pregunta marcada)
 * y cada llamada del verificador anotada en `ai_usage_log` con quien la hace.
 */
function conVerificadorDelAlumno(
  viewer: { id: string; isGuest: boolean },
  anotaciones: Promise<void>[],
): Pick<NonNullable<Parameters<typeof generateQuiz>[3]>, 'enVivo' | 'verificador'> {
  const model = idModeloPara('verificar_pregunta')
  return {
    enVivo: { alPregunta: () => {} },
    verificador: {
      soloVerificadas: true,
      alUso: ({ ok, usage }) => {
        anotaciones.push(registrarLlamadaDeVerificador({ userId: viewer.id, isGuest: viewer.isGuest, model, ok, usage }))
      },
    },
  }
}
