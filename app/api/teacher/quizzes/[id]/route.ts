import { leerDocente } from '@/lib/docente-de-quizzes'
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getQuizImpact } from '@/lib/teacher-quizzes-server'
import { leerMandadas } from '@/lib/mandadas-server'
import { tituloDelOriginal } from '@/lib/duplicar-tarea'
import { captureRouteFailure } from '@/lib/observability'
import { cuestionarioEsBorrador, frenoPorBorrador, marcarBorrador } from '@/lib/borrador-docente-server'
import { BORRADOR, ERRORES_API, MIS_TAREAS, REVISION_DEL_CUESTIONARIO } from '@/lib/textos'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { CODIGO_TOPE, errorDeTopesDeCuestionario, TOPES_DOCENTE } from '@/lib/topes-docente'
import { leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import { tieneLa062 } from '@/lib/diagnostico-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { conIdsUnicos } from '@/lib/ids-de-preguntas'
import { conservarMarcas, idsSinContar, quedaAlgunaQueCuente, sinMarcas } from '@/lib/no-contar'
import { preguntaIncompletaEntre } from '@/lib/pregunta-completa'
import { clavesCambiadas, type ClavesCambiadas, type ResumenDelRecalculo } from '@/lib/clave-cambiada'
import { loteDeRecalculo, SIN_RECALCULO, sumarResumenes } from '@/lib/recorregir-clave-server'
import type { Question } from '@/lib/types'

/**
 * L1: la copia de un cuestionario de diagnóstico sigue siendo ESE cuestionario
 * del diagnóstico (tipo, diagnóstico y unidad), y el original congelado deja
 * de figurar en él: si no, la ficha mostraría la unidad dos veces, una sin
 * asignación. Lo cargado a mano desde el impreso pasa con la asignación.
 *
 * Las asignaciones pasan a la copia (el aula sirve la versión corregida; los intentos hechos conservan su `assignment_id`). Todo va en
 * UNA transacción, con la copia ya como diagnóstico antes de recibirlas (EQD2.6): o pasa entero o no pasa nada, y se puede reintentar.
 * Lo que puede faltar por migración se averigua antes: sin la 027 `tipo` viene null; sin la 062 no se nombra `variante`.
 * El INSERT de la copia (`insertar`, con el id ya reservado) es el primer paso: si algo falla no queda una copia suelta.
 *
 * EQE2.3 (G4): si cambió una respuesta correcta, los intentos ya hechos se vuelven a corregir en esa misma transacción.
 */
async function pasarALaCopia(docenteId: string, originalId: number, copiaId: number, original: { tipo?: unknown; diagnostico_id?: unknown; questions?: unknown }, insertar: ReturnType<typeof sql>, claves: ClavesCambiadas) {
  const tipo = typeof original.tipo === 'string' ? original.tipo : null
  const conVariante = original.diagnostico_id != null && (await tieneLa062())
  const pasos = [insertar]
  if (tipo !== null) {
    pasos.push(sql`
      UPDATE teacher_quizzes c
         SET tipo = o.tipo, diagnostico_id = o.diagnostico_id, unidad_id = o.unidad_id
        FROM teacher_quizzes o
       WHERE c.id = ${copiaId} AND o.id = ${originalId}
    `)
  }
  if (original.diagnostico_id != null) {
    // AQ5: la copia también hereda la `variante` (062); sin la columna queda el título.
    if (conVariante) pasos.push(sql`UPDATE teacher_quizzes c SET variante = o.variante FROM teacher_quizzes o WHERE c.id = ${copiaId} AND o.id = ${originalId}`)
    pasos.push(sql`UPDATE teacher_quizzes SET diagnostico_id = NULL WHERE id = ${originalId}`)
    pasos.push(sql`UPDATE diagnostico_resultados_impresos SET teacher_quiz_id = ${copiaId} WHERE teacher_quiz_id = ${originalId}`)
  }
  // EQE5.2: si en el medio cambió qué preguntas cuentan, la copia nacería sin esa marca y con los totales corridos: el cast falla,
  // no se guarda nada y al reintentar se lee de nuevo.
  pasos.push(sql`
    SELECT CASE WHEN q.questions IS DISTINCT FROM ${JSON.stringify(original.questions ?? null)}::jsonb THEN ('cambio-la-tarea-' || q.id)::int END AS igual
    FROM teacher_quizzes q WHERE q.id = ${originalId} FOR UPDATE
  `)
  pasos.push(sql`
    UPDATE classroom_assignments
       SET teacher_quiz_id = ${copiaId}, updated_at = NOW()
     WHERE teacher_quiz_id = ${originalId}
    RETURNING id
  `)
  const lugarDeLasAsignaciones = pasos.length - 1
  const lote = await loteDeRecalculo(docenteId, originalId, claves.recorregibles)
  if (lote) pasos.push(...lote.pasos)
  const resultados = (await sql.transaction(pasos)) as unknown[][]
  const recalculo = await conLosDeUltimoMomento(docenteId, copiaId, claves, lote ? lote.resumir(resultados[resultados.length - 1]) : SIN_RECALCULO)
  return { copia: resultados[0][0] as Record<string, unknown>, tipo: tipo ?? 'tarea', reasignadas: resultados[lugarDeLasAsignaciones].length, recalculo }
}

/** Quien entregó justo mientras se guardaba quedó con la clave vieja: una segunda pasada, que casi siempre no encuentra nada. */
async function conLosDeUltimoMomento(docenteId: string, copiaId: number, claves: ClavesCambiadas, hasta: typeof SIN_RECALCULO): Promise<ResumenDelRecalculo> {
  try {
    const lote = await loteDeRecalculo(docenteId, copiaId, claves.recorregibles)
    if (!lote) return { ...hasta, distintas: claves.distintas }
    const resultados = lote.pasos.length > 0 ? ((await sql.transaction(lote.pasos)) as unknown[][]) : [[]]
    return { ...sumarResumenes(hasta, lote.resumir(resultados[resultados.length - 1])), distintas: claves.distintas }
  } catch (error) {
    // La copia y las notas de antes ya están guardadas.
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]', operation: 'PATCH' })
    return { ...hasta, distintas: claves.distintas }
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenVerEsteRecurso }, { status: 403 })
  }
  const userId = teacher.id

  try {
    const { id } = await params
    const quizId = Number(id)
    if (!esIdDeLaBase(quizId)) {
      return NextResponse.json({ error: ERRORES_API.tareaNoValida }, { status: 400 })
    }

    const rows = await sql`
      SELECT id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at,
             to_jsonb(q) ->> 'tipo' AS tipo,
             to_jsonb(q) ->> 'borrador' AS borrador
      FROM teacher_quizzes q
      WHERE id = ${quizId} AND user_id = ${userId}
      LIMIT 1
    `

    if (rows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })
    }

    // C496 · A quién se mandó: la pantalla de edición no habla de aprobar lo ya mandado. Si falla, la tarea se abre igual.
    const mandadas = await leerMandadas(userId, quizId)
      .then((m) => m.get(quizId))
      .catch((error) => {
        captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]', operation: 'GET mandadas' })
        return undefined
      })

    return NextResponse.json({ quiz: mandadas ? { ...rows[0], mandadas } : rows[0] })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLaTareaProba },
      { status: 500 }
    )
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEditarTareas }, { status: 403 })
  }
  const userId = teacher.id

  try {
    const { id } = await params
    const quizId = Number(id)
    if (!esIdDeLaBase(quizId)) {
      return NextResponse.json({ error: ERRORES_API.tareaNoValida }, { status: 400 })
    }

    const existingRows = await sql`
      SELECT id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context,
             to_jsonb(q) ->> 'tipo' AS tipo, to_jsonb(q) ->> 'diagnostico_id' AS diagnostico_id
      FROM teacher_quizzes q
      WHERE id = ${quizId} AND user_id = ${userId}
      LIMIT 1
    `

    if (existingRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })
    }

    const existing = existingRows[0]
    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()

    // BM2f: si viene un nombre, tiene que ser texto y no vacío; si no viene, se conserva el actual.
    // El largo (hasta 120; un título viejo más largo entra sólo reenviado igual) lo mide, una sola vez, errorDeTopesDeCuestionario.
    if (body?.title !== undefined && body?.title !== null) {
      if (typeof body.title !== 'string') {
        return NextResponse.json({ error: BORRADOR.tituloInvalido }, { status: 400 })
      }
      if (body.title.trim() === '') return NextResponse.json({ error: BORRADOR.tituloVacio }, { status: 400 })
      // LS404: sin caracteres de control. Un título viejo que ya los traía se puede reenviar igual (el autoguardado no se rompe).
      const leido = leerCampo(body.title, { max: Infinity })
      if (!leido.ok && body.title.trim() !== String(existing.title ?? '').trim()) {
        return NextResponse.json({ error: mensajeDeCampo(leido.motivo, TOPES_DOCENTE.titulo) }, { status: 400 })
      }
    }
    const title = typeof body?.title === 'string' ? body.title.trim() : String(existing.title)
    const status = body?.status === 'pending_share' ? 'pending_share' : body?.status === 'saved' ? 'saved' : String(existing.status)
    // EQB16.1: lo que llega se guarda sin ids repetidos; lo que no viene no se toca.
    // EQE5.2: «No contar» tiene su propia ruta (recalcula las notas): al editar, las marcas quedan como estaban.
    const questions = Array.isArray(body?.questions)
      ? conservarMarcas(conIdsUnicos(Array.isArray(existing.questions) ? (existing.questions as unknown[]) : []), conIdsUnicos(body.questions as unknown[]))
      : existing.questions
    if (Array.isArray(body?.questions) && !quedaAlgunaQueCuente(questions as unknown[])) {
      return NextResponse.json({ error: REVISION_DEL_CUESTIONARIO.noContar.ningunaContaria }, { status: 400 })
    }
    const selectedTopics = Array.isArray(body?.selectedTopics) ? body.selectedTopics : existing.selected_topics

    // LS273b: cada campo se mide sólo si viene en el pedido, y lo que ya estaba pasado de un tope se puede
    // seguir editando mientras no crezca (un cuestionario viejo no queda sin poder guardarse).
    const preguntasGuardadas = Array.isArray(existing.questions) ? (existing.questions as unknown[]) : null
    const excedido = errorDeTopesDeCuestionario(
      {
        title: typeof body?.title === 'string' ? body.title.trim() : undefined,
        selectedTopics: Array.isArray(body?.selectedTopics) ? body.selectedTopics : undefined,
        questions: Array.isArray(body?.questions) ? body.questions : undefined,
      },
      {
        title: String(existing.title ?? ''),
        preguntas: preguntasGuardadas ? preguntasGuardadas.length : Number(existing.question_count),
        temas: Array.isArray(existing.selected_topics) ? existing.selected_topics.length : undefined,
        caracteresDePreguntas: JSON.stringify(existing.questions ?? null).length,
        caracteresDeTemas: JSON.stringify(existing.selected_topics ?? null).length,
      },
    )
    if (excedido) return NextResponse.json({ error: excedido, codigo: CODIGO_TOPE }, { status: 400 })

    // L47 · C587: una tarea lista (o que pasa a estarlo) no queda con preguntas sin terminar. En una ya lista, lo que
    // estaba así y llega igual no traba el resto; «Listo: guardar» las revisa todas. Se pregunta si es borrador solo si
    // hay algo incompleto.
    const lleganPreguntas = Array.isArray(body?.questions)
    const sinTerminar = lleganPreguntas || body?.borrador === false ? preguntaIncompletaEntre(Array.isArray(questions) ? questions : []) : null
    if (sinTerminar) {
      const borradorHoy = await cuestionarioEsBorrador(quizId, userId)
      const frena = borradorHoy
        ? (body?.borrador === false ? sinTerminar : null)
        : lleganPreguntas ? preguntaIncompletaEntre(questions as unknown[], conIdsUnicos(preguntasGuardadas ?? [])) : null
      if (frena) return NextResponse.json({ error: frena }, { status: 400 })
    }

    // ─── Copy-on-write cuando ya hay alumnos que rindieron ───────────────────
    //
    // El alumno recibe las preguntas por JOIN en vivo contra esta misma fila
    // (ver lib/teacher-quizzes-server.ts), así que un UPDATE le cambia el
    // examen debajo de los pies. Cuando ya hay intentos, editar en el lugar
    // deja de ser una edición y pasa a ser reescribir algo que alguien rindió.
    //
    // El chequeo vive ACÁ y no sólo en el diálogo del docente: la confirmación
    // de la UI es cortesía, la garantía tiene que estar del lado del servidor.
    // Y nunca es automático — se responde 409 con el detalle para que el
    // docente decida, que es exactamente lo que pidió el pedido.
    // AM5: un borrador no se manda a compartir (`pending_share`): primero «Listo: guardar».
    if (body?.status === 'pending_share') {
      const freno = await frenoPorBorrador(quizId, userId)
      if (freno) return freno
    }

    const cambianLasPreguntas = Array.isArray(body?.questions)
    const strategy = body?.strategy === 'copy' ? 'copy' : 'in_place'

    if (cambianLasPreguntas) {
      const impact = await getQuizImpact(quizId)

      if (impact.requiresDecision && strategy !== 'copy') {
        return NextResponse.json(
          {
            error: ERRORES_API.estaTareaYaFueRendidaElegi,
            requiresDecision: true,
            impact,
          },
          { status: 409 },
        )
      }

      if (strategy === 'copy') {
        // La copia nace con las preguntas nuevas; el original queda congelado
        // sosteniendo los intentos ya hechos, que siguen siendo auditables.
        const reservado = (await sql`SELECT nextval(pg_get_serial_sequence('teacher_quizzes', 'id'))::int AS id`) as { id: number }[]
        const copiaId = Number(reservado[0].id)
        const insertar = sql`
          INSERT INTO teacher_quizzes (
            id, user_id, teacher_program_id, title, subject_name, mode, status,
            selected_topics, question_count, questions, pedagogy_context, created_at, updated_at
          )
          VALUES (
            ${copiaId}, ${userId}, ${existing.teacher_program_id}, ${title}, ${existing.subject_name},
            ${existing.mode}, ${status}, ${JSON.stringify(selectedTopics)},
            ${Array.isArray(questions) ? questions.length : Number(existing.question_count)},
            ${JSON.stringify(questions)}, ${existing.pedagogy_context}, NOW(), NOW()
          )
          RETURNING id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at
        `

        const claves = clavesCambiadas(conIdsUnicos(preguntasGuardadas ?? []) as Question[], questions as Question[])
        const { copia, tipo, reasignadas, recalculo } = await pasarALaCopia(userId, quizId, copiaId, existing, insertar, claves)

        // EQC12.2: que no queden dos tareas con el mismo nombre. Si no se puede, la copia ya está guardada igual.
        let original: { id: number; title: string } | undefined
        if (tituloDelOriginal(String(existing.title ?? ''), title)) {
          try {
            // EQC15.2: con las versiones que ya tiene, para no repetir el nombre.
            const conMarca = `%${MIS_TAREAS.versionAnterior.slice(0, -1)}%`
            const marcadas = (await sql`
              SELECT title FROM teacher_quizzes WHERE user_id = ${userId} AND title LIKE ${conMarca}
              ORDER BY id DESC LIMIT 500
            `) as { title: string }[]
            const nombreViejo = tituloDelOriginal(String(existing.title ?? ''), title, marcadas.map((m) => m.title))!
            await sql`UPDATE teacher_quizzes SET title = ${nombreViejo} WHERE id = ${quizId} AND user_id = ${userId}`
            original = { id: quizId, title: nombreViejo }
          } catch (error) {
            captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]', operation: 'PATCH' })
          }
        }

        return NextResponse.json({
          quiz: { ...copia, tipo },
          copiado: true,
          originalId: quizId,
          original,
          reasignadas,
          recalculo,
        })
      }
    }

    const rows = await sql`
      UPDATE teacher_quizzes
      SET
        title = ${title},
        status = ${status},
        selected_topics = ${JSON.stringify(selectedTopics)},
        question_count = ${Array.isArray(questions) ? questions.length : Number(existing.question_count)},
        questions = ${JSON.stringify(questions)},
        updated_at = NOW()
      WHERE id = ${quizId} AND user_id = ${userId}
      RETURNING id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at
    `

    // AM5: «Listo: guardar» pasa el borrador a listo. Nunca al revés: un cuestionario ya
    // guardado (y quizá asignado) no vuelve a ser borrador por un PATCH.
    let borrador: string | null = null
    if (body?.borrador === false) {
      if ((await marcarBorrador(quizId, userId, false)) === 'ninguna') {
        return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })
      }
    } else {
      borrador = (await cuestionarioEsBorrador(quizId, userId)) ? 'true' : null
    }

    return NextResponse.json({ quiz: { ...rows[0], borrador } })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]', operation: 'PATCH' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosActualizarLaTareaProba },
      { status: 500 }
    )
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEliminarTareas }, { status: 403 })
  }
  const userId = teacher.id

  try {
    const { id } = await params
    const quizId = Number(id)
    if (!esIdDeLaBase(quizId)) {
      return NextResponse.json({ error: ERRORES_API.tareaNoValida }, { status: 400 })
    }

    const rows = await sql`
      DELETE FROM teacher_quizzes
      WHERE id = ${quizId} AND user_id = ${userId}
      RETURNING id
    `

    if (rows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]', operation: 'DELETE' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosEliminarLaTareaProba },
      { status: 500 }
    )
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenDuplicarTareas }, { status: 403 })
  }
  const userId = teacher.id

  try {
    const { id } = await params
    const quizId = Number(id)
    if (!esIdDeLaBase(quizId)) {
      return NextResponse.json({ error: ERRORES_API.tareaNoValida }, { status: 400 })
    }

    const body = await req.json().catch(() => ({}))
    const action = String(body?.action || '')
    if (action !== 'duplicate') {
      return NextResponse.json({ error: ERRORES_API.noReconocemosEsaAccion }, { status: 400 })
    }

    const sourceRows = await sql`
      SELECT teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context
      FROM teacher_quizzes
      WHERE id = ${quizId} AND user_id = ${userId}
      LIMIT 1
    `

    if (sourceRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })
    }

    const source = sourceRows[0]

    // AM5: un borrador no se duplica; primero se guarda.
    const freno = await frenoPorBorrador(quizId, userId)
    if (freno) return freno

    const newRows = await sql`
      INSERT INTO teacher_quizzes (
        user_id,
        teacher_program_id,
        title,
        subject_name,
        mode,
        status,
        selected_topics,
        question_count,
        questions,
        pedagogy_context,
        created_at,
        updated_at
      )
      VALUES (
        ${userId},
        ${source.teacher_program_id},
        ${`${source.title} (copia)`},
        ${source.subject_name},
        ${source.mode},
        ${source.status},
        ${source.selected_topics},
        ${source.question_count},
        ${idsSinContar(Array.isArray(source.questions) ? source.questions : []).length > 0 ? JSON.stringify(sinMarcas(source.questions as unknown[])) : source.questions},
        ${source.pedagogy_context},
        NOW(),
        NOW()
      )
      RETURNING id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at
    `

    return NextResponse.json({ quiz: newRows[0] })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosDuplicarLaTareaProba },
      { status: 500 }
    )
  }
}
