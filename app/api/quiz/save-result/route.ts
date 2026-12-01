import { sql } from '@/lib/db'
import { laBaseAceptaElTipo } from '@/lib/tipos-moodle-server'
import { esTipoMoodle, payloadDeRespuesta } from '@/lib/tipos-moodle'
import { anotarIntentoEnLaRacha } from '@/lib/racha-server'
import { resolverPorAciertos } from '@/lib/a-reforzar-server'
import { NextResponse, after } from 'next/server'
import { debugLog } from '@/lib/utils'
import { getViewer } from '@/lib/auth-session'
import { ASSIGNMENT_STATE_LABEL, assignmentState, canStartAssignment } from '@/lib/classrooms'
import { captureRouteFailure } from '@/lib/observability'
import { puedeEntregarDiagnostico } from '@/lib/diagnostico-alumnos'
import { MIS_GRUPOS } from '@/lib/textos'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { buscarIntentoPrevio, esDuplicado, limpiarClientAttemptId, type IntentoPrevio } from '@/lib/intento-idempotente-server'
import { aprueba } from '@/lib/answer-grading'
import { grupoDeLaPracticaExtra } from '@/lib/practica-extra-server'
import { avisarQuePractico } from '@/lib/mail-practico-server'
import { preguntasDeLaTarea } from '@/lib/tarea-alumno-server'
import { recalcularIntento } from '@/lib/corregir-servidor'
import { leerVeredicto } from '@/lib/veredicto-corta'
import { reveladasDelIntento, tieneLa057 } from '@/lib/respuestas-reveladas-server'

/** M1: la respuesta de un intento que ya estaba guardado (reintento del mismo resultado). */
function respuestaDeIntentoPrevio(intento: IntentoPrevio) {
  return NextResponse.json({
    success: true,
    quizAttemptId: intento.quizAttemptId,
    classroomId: intento.classroomId,
    assignmentId: intento.assignmentId,
    attemptNumber: intento.attemptNumber,
    duplicado: true,
    message: 'Resultado ya guardado',
  })
}

/**
 * Validates that this student may submit an attempt for an assigned quiz, and
 * returns which attempt number it is. Re-checks the window server-side because
 * the client could have had the page open since before the deadline.
 */
/** Forma del SELECT de abajo — DDL en scripts/015-classrooms.sql. */
interface AssignmentContextRow {
  id: number
  classroom_id: number
  opens_at: Date | null
  due_at: Date | null
  max_attempts: number | null
  classroom_status: 'open' | 'closed'
  /** L0 (028): leídas con to_jsonb, NULL sin la migración. */
  solo_user_id: string | null
  solo_invitacion_id: string | null
}

async function resolveAssignmentContext(userId: string, assignmentId: number) {
  const rows = (await sql`
    SELECT a.id, a.classroom_id, a.opens_at, a.due_at, a.max_attempts, c.status AS classroom_status,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id
    JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = ${userId} AND m.status = 'active'
    WHERE a.id = ${assignmentId}
    LIMIT 1
  `) as AssignmentContextRow[]

  if (rows.length === 0) return { error: 'No encontramos ese cuestionario en tus aulas.', status: 404 as const }

  // AD3a: si la tarea es para varios, su lista (sin la 052 no cambia nada).
  const [row] = (await conDestinatarios([rows[0]])) as AssignmentContextRow[]
  // L0: un intento sobre la asignación individual de otra persona se rechaza.
  if (!visibleParaAlumno(destinatarioDeFila(row as unknown as Record<string, unknown>), userId)) {
    return { error: 'Este cuestionario es para otro alumno.', status: 403 as const }
  }
  const attemptRows = (await sql`
    SELECT COUNT(*)::int AS used FROM quiz_attempts
    WHERE assignment_id = ${assignmentId} AND user_id = ${userId}
  `) as { used: number }[]

  const attemptsUsed = Number(attemptRows[0]?.used ?? 0)
  const state = assignmentState(
    {
      opensAt: row.opens_at ? new Date(row.opens_at).toISOString() : null,
      dueAt: row.due_at ? new Date(row.due_at).toISOString() : null,
      maxAttempts: row.max_attempts === null ? null : Number(row.max_attempts),
    },
    attemptsUsed,
    new Date(),
    row.classroom_status
  )

  if (!canStartAssignment(state)) {
    // AD1: un diagnóstico que se cerró hace poco acepta la entrega de quien ya lo estaba rindiendo.
    if (state === 'vencida') {
      const tipo = (await sql`
        SELECT to_jsonb(q) ->> 'tipo' AS tipo FROM teacher_quizzes q
        JOIN classroom_assignments a ON a.teacher_quiz_id = q.id WHERE a.id = ${assignmentId} LIMIT 1
      `) as { tipo: string | null }[]
      if (tipo[0]?.tipo === 'diagnostico') {
        if (puedeEntregarDiagnostico(state, row.due_at, new Date(), attemptsUsed, row.max_attempts === null ? null : Number(row.max_attempts))) {
          return { classroomId: Number(row.classroom_id), assignmentId, attemptNumber: attemptsUsed + 1 }
        }
        return { error: MIS_GRUPOS.seguimiento.cerradoParaEntregar, status: 403 as const }
      }
    }
    return { error: ASSIGNMENT_STATE_LABEL[state], status: 403 as const }
  }

  return { classroomId: Number(row.classroom_id), assignmentId, attemptNumber: attemptsUsed + 1 }
}

export async function POST(req: Request) {
  try {
    debugLog('[v0] Save-result API called')

    // Guests count: they're a real users row, so their attempts, mastery and
    // tips are stored exactly like a signed-in student's.
    const viewer = await getViewer()
    const userId = viewer?.id ?? null

    if (!userId) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }

    const body = await req.json()
    debugLog('[v0] Request body received, subject:', body.subject)
    const {
      subject,
      mode,
      topics,
      totalQuestions: totalDelCliente,
      correctAnswers: correctasDelCliente,
      ungradedAnswers: sinCalificarDelCliente,
      score: notaDelCliente,
      answers: respuestasDelCliente,
    } = body
    // AL0: en una tarea, estas cifras y las respuestas se recalculan abajo con
    // las preguntas de la base; las del cliente sólo valen para la práctica.
    let totalQuestions = totalDelCliente
    let correctAnswers = correctasDelCliente
    let rawUngradedAnswers = sinCalificarDelCliente
    let score = notaDelCliente
    let answers = respuestasDelCliente

    const cleanSubject = subject || 'Matemática'

    // M1: un reintento del mismo resultado (mismo `clientAttemptId`) devuelve
    // el intento que ya estaba, sin insertar otro. Va ANTES de revisar la
    // ventana y el cupo: el primer envío pudo haber gastado el último intento,
    // y el reintento tiene que recibir 200, no "sin intentos". Sin la 029
    // (`sin-columna`), el id se ignora y se guarda como siempre.
    const clientAttemptId = limpiarClientAttemptId(body?.clientAttemptId)
    let guardarClientAttemptId = false
    if (clientAttemptId) {
      const previo = await buscarIntentoPrevio(userId, clientAttemptId)
      if (previo.tipo === 'existe') return respuestaDeIntentoPrevio(previo.intento)
      guardarClientAttemptId = previo.tipo === 'nuevo'
    }

    // Attempts made inside an aula carry the link; free practice doesn't.
    const rawAssignmentId = Number(body?.assignmentId)
    const hasAssignment = Number.isFinite(rawAssignmentId) && rawAssignmentId > 0

    let classroomId: number | null = null
    let assignmentId: number | null = null
    const rawPracticaExtraId = Number(body?.practicaExtraId)
    let practicaExtraId: number | null = Number.isInteger(rawPracticaExtraId) && rawPracticaExtraId > 0 ? rawPracticaExtraId : null
    let attemptNumber: number | null = null

    if (hasAssignment) {
      const context = await resolveAssignmentContext(userId, rawAssignmentId)
      if ('error' in context) {
        return NextResponse.json({ error: context.error }, { status: context.status })
      }
      classroomId = context.classroomId
      assignmentId = context.assignmentId
      attemptNumber = context.attemptNumber
    } else if (practicaExtraId) {
      // P4: una práctica extra de una tarea. No es un intento de la tarea
      // (assignment_id queda NULL): es práctica del grupo de esa tarea. Si la
      // práctica no es de este alumno, o ya tiene intento, se guarda como
      // práctica suelta, sin grupo ni vínculo.
      classroomId = await grupoDeLaPracticaExtra(userId, practicaExtraId)
      if (classroomId === null) practicaExtraId = null
    } else {
      const rawClassroomId = Number(body?.classroomId)
      if (Number.isFinite(rawClassroomId) && rawClassroomId > 0) {
        // Free practice inside an aula: tag it so the teacher sees the
        // activity, but only if the student really belongs to that aula.
        const membership = await sql`
          SELECT 1 FROM classroom_members
          WHERE classroom_id = ${rawClassroomId} AND user_id = ${userId} AND status = 'active'
          LIMIT 1
        `
        if (membership.length > 0) classroomId = rawClassroomId
      }
    }

    // AL0: una tarea se corrige acá, con las preguntas guardadas. Del cliente
    // sólo se toma qué eligió en cada una (y el veredicto firmado de la IA en
    // las cortas): ni `isCorrect`, ni el puntaje, ni la respuesta correcta.
    if (assignmentId !== null) {
      const preguntas = await preguntasDeLaTarea(assignmentId)
      // Sin preguntas guardadas no hay contra qué corregir: no se toman las cifras del cliente.
      if (preguntas.length === 0) {
        return NextResponse.json({ error: 'No pudimos corregir esta tarea. Volvé a abrirla.' }, { status: 400 })
      }
      // 057: lo que /corregir fijó en este intento manda sobre lo que diga el cliente.
      const fijadas = (await tieneLa057()) ? await reveladasDelIntento(userId, assignmentId, attemptNumber ?? 1) : undefined
      const recalculado = recalcularIntento(
        preguntas,
        Array.isArray(respuestasDelCliente) ? respuestasDelCliente : [],
        (respuesta, texto) =>
          leerVeredicto(respuesta.veredicto, { userId, assignmentId: assignmentId as number, questionId: String(respuesta.questionId), texto }),
        fijadas,
      )
      // Un cuerpo ilegible es un error; una entrega vacía (se acabó el tiempo, o
      // no respondió nada) se guarda como intento con nota 0, todo sin responder.
      if (recalculado.answers.length === 0 && (!Array.isArray(respuestasDelCliente) || recalculado.ilegibles > 0)) {
        return NextResponse.json({ error: 'No pudimos leer tus respuestas. Volvé a abrir la tarea.' }, { status: 400 })
      }
      answers = recalculado.answers
      totalQuestions = recalculado.total
      correctAnswers = recalculado.correctas
      rawUngradedAnswers = recalculado.sinCalificar
      score = recalculado.nota
    }

    // 1. Verificar/crear usuario en nuestra DB
    // The user is upserted at sign-in time in auth.ts, so this is a safety net.
    const existingUser = await sql`
      SELECT id FROM users WHERE id = ${userId}
    `

    if (existingUser.length === 0) {
      // Fallback: create minimal user row if somehow missing
      await sql`
        INSERT INTO users (id, email, created_at, updated_at)
        VALUES (${userId}, '', NOW(), NOW())
        ON CONFLICT (id) DO NOTHING
      `
    }

    // 2. Calcular incorrect_answers y passed
    // Las sin calificar se restan explícitamente: `total - correctas` las
    // contaría como errores, que es exactamente el bug que la migración 021
    // viene a cerrar. El cliente manda la cifra; se recuenta igual desde
    // `answers` porque este endpoint no puede confiar en que el número que le
    // llega sea coherente con el detalle que le llega al lado.
    const ungradedFromAnswers = Array.isArray(answers)
      ? answers.filter((a: { gradingStatus?: string }) => a?.gradingStatus === 'ungraded').length
      : 0
    const ungradedAnswers = Number.isFinite(Number(rawUngradedAnswers))
      ? Math.max(Number(rawUngradedAnswers), ungradedFromAnswers)
      : ungradedFromAnswers
    const incorrectAnswers = totalQuestions - correctAnswers - ungradedAnswers
    const passed = aprueba(score)

    // Map topics to a clean array of strings (names) for the quiz_attempts table
    const topicsStrings: string[] = Array.isArray(topics)
      ? topics.map((t) => (typeof t === 'string' ? t : String(t?.name || t?.id || '')))
      : [typeof topics === 'string' ? topics : String(topics?.name || topics?.id || '')]

    // 3 y 4. El intento y sus respuestas, juntos o nada (M1). Antes eran
    // consultas sueltas: si la conexión se cortaba a mitad, quedaba un intento
    // con la mitad de las respuestas, y con el reintento idempotente ese
    // intento a medias pasaría por bueno. El id se reserva primero porque las
    // consultas de una transacción del driver HTTP no se pasan resultados.
    debugLog('[v0] Creating quiz attempt...')
    const reservado = (await sql`
      SELECT nextval(pg_get_serial_sequence('quiz_attempts', 'id'))::int AS id
    `) as { id: number }[]
    const quizAttemptId = Number(reservado[0].id)

    const consultas = [
      guardarClientAttemptId
        ? sql`
            INSERT INTO quiz_attempts (
              id, user_id, subject, mode, topics, total_questions,
              correct_answers, incorrect_answers, ungraded_answers, score, passed,
              classroom_id, assignment_id, attempt_number,
              started_at, completed_at, client_attempt_id
            )
            VALUES (
              ${quizAttemptId}, ${userId}, ${cleanSubject}, ${mode}, ${topicsStrings}, ${totalQuestions},
              ${correctAnswers}, ${incorrectAnswers}, ${ungradedAnswers}, ${score}, ${passed},
              ${classroomId}, ${assignmentId}, ${attemptNumber},
              NOW(), NOW(), ${clientAttemptId}
            )
          `
        : sql`
            INSERT INTO quiz_attempts (
              id, user_id, subject, mode, topics, total_questions,
              correct_answers, incorrect_answers, ungraded_answers, score, passed,
              classroom_id, assignment_id, attempt_number,
              started_at, completed_at
            )
            VALUES (
              ${quizAttemptId}, ${userId}, ${cleanSubject}, ${mode}, ${topicsStrings}, ${totalQuestions},
              ${correctAnswers}, ${incorrectAnswers}, ${ungradedAnswers}, ${score}, ${passed},
              ${classroomId}, ${assignmentId}, ${attemptNumber},
              NOW(), NOW()
            )
          `,
    ]

    // P4: el vínculo con la práctica extra va aparte del INSERT, para que el
    // INSERT de siempre no nombre una columna que sin la 036 no existe (sin la
    // 036, `practicaExtraId` ya quedó en null más arriba).
    if (practicaExtraId) {
      consultas.push(sql`UPDATE quiz_attempts SET practica_extra_id = ${practicaExtraId} WHERE id = ${quizAttemptId}`)
    }

    // Cada respuesta. multiple_choice sigue escribiendo las columnas
    // legacy (options/selected_answer/correct_answer) para no romper lectores
    // existentes; el resto usa answer_payload (ver migracion 013).
    debugLog('[v0] Saving', answers.length, 'answers...')
    // Ronda T · F2 a F7: sin la 042, un tipo como en Moodle se guarda como
    // respuesta corta (el tipo real viaja en el payload). Se pregunta una vez.
    const tiposMoodle: string[] = [...new Set<string>(answers.map((a: { type?: string }) => String(a.type ?? '')).filter(esTipoMoodle))]
    const tiposSinLugar = new Set<string>()
    for (const tipo of tiposMoodle) if (!(await laBaseAceptaElTipo(tipo))) tiposSinLugar.add(tipo)
    for (let i = 0; i < answers.length; i++) {
      const answer = answers[i]
      const tipoReal = answer.type || 'multiple_choice'
      const questionType = tiposSinLugar.has(tipoReal) ? 'short_answer' : tipoReal

      const isLegacyMultipleChoice = questionType === 'multiple_choice'
      const options = isLegacyMultipleChoice ? JSON.stringify(answer.options) : null
      const selectedAnswerColumn = isLegacyMultipleChoice ? answer.selectedAnswer : null
      const correctAnswerColumn = isLegacyMultipleChoice ? answer.correctAnswer : null

      let answerPayload: string | null = null
      if (questionType === 'true_false') {
        answerPayload = JSON.stringify({ selectedAnswer: answer.selectedAnswer, correctAnswer: answer.correctAnswer })
      } else if (questionType === 'numeric') {
        answerPayload = JSON.stringify({
          selectedValue: answer.selectedValue,
          correctAnswer: answer.correctAnswer,
          tolerance: answer.tolerance ?? null,
          // K2: lo que escribió (`6/8`) y la fracción esperada, si la pregunta
          // la trae. Ausentes en las filas de antes: el historial cae al número.
          ...(typeof answer.selectedText === 'string' ? { selectedText: answer.selectedText.slice(0, 100) } : {}),
          ...(answer.fraccion ? { fraccion: answer.fraccion, exigeIrreducible: answer.exigeIrreducible === true } : {}),
          ...(answer.forma === 'factorizacion' ? { forma: 'factorizacion' } : {}),
        })
      } else if (payloadDeRespuesta(answer)) {
        // Ronda T · F2 a F7: todo lo del tipo y, además, lo elegido y lo
        // correcto en texto (lo lee cualquier pantalla que no conoce el tipo).
        answerPayload = JSON.stringify(payloadDeRespuesta(answer))
      } else if (questionType === 'short_answer') {
        answerPayload = JSON.stringify({
          selectedText: answer.selectedText,
          acceptedAnswers: answer.acceptedAnswers,
          // Sólo se escribe cuando NO se pudo corregir: la ausencia del campo
          // es "corregida", que es lo que son todas las filas anteriores.
          ...(answer.gradingStatus === 'ungraded'
            ? { gradingStatus: 'ungraded', gradingReason: 'ai_unavailable' }
            : {}),
        })
      }

      // NULL, no false: en SQL es "desconocido", que es exactamente el caso.
      // Un `WHERE NOT is_correct` futuro las excluye en vez de contarlas como
      // errores — ver el porqué en scripts/021-ungraded-answers.sql.
      const isCorrectColumn = answer.gradingStatus === 'ungraded' ? null : answer.isCorrect

      consultas.push(sql`
        INSERT INTO quiz_answers (
          quiz_attempt_id,
          question_index,
          question_id,
          question_text,
          question_type,
          options,
          selected_answer,
          correct_answer,
          answer_payload,
          is_correct,
          explanation,
          topic_name,
          created_at
        ) VALUES (
          ${quizAttemptId},
          ${i},
          ${answer.questionId || `q-${i}`},
          ${answer.questionText},
          ${questionType},
          ${options},
          ${selectedAnswerColumn},
          ${correctAnswerColumn},
          ${answerPayload},
          ${isCorrectColumn},
          ${answer.explanation || ''},
          ${answer.topicName || ''},
          NOW()
        )
      `)
    }

    try {
      await sql.transaction(consultas)
    } catch (error) {
      // Dos envíos del mismo resultado al mismo tiempo: el índice único de la
      // 029 frena al segundo, que devuelve el que ganó.
      if (clientAttemptId && guardarClientAttemptId && esDuplicado(error)) {
        const ganador = await buscarIntentoPrevio(userId, clientAttemptId)
        if (ganador.tipo === 'existe') return respuestaDeIntentoPrevio(ganador.intento)
        return NextResponse.json({ error: 'Ese resultado ya se guardó desde otra cuenta.' }, { status: 409 })
      }
      throw error
    }
    debugLog('[v0] Quiz attempt created with ID:', quizAttemptId)
    debugLog('[v0] All answers saved')

    // O4: la racha, en la base. Aprobar suma, no aprobar vuelve a cero. Nunca
    // lanza; sin la 032 devuelve null y la pantalla usa la del navegador.
    // AD1: un diagnóstico no es una nota: no suma ni corta la racha.
    let esDiagnostico = false
    if (assignmentId !== null) {
      const filas = (await sql`
        SELECT to_jsonb(q) ->> 'tipo' AS tipo FROM teacher_quizzes q
        JOIN classroom_assignments a ON a.teacher_quiz_id = q.id WHERE a.id = ${assignmentId} LIMIT 1
      `) as { tipo: string | null }[]
      esDiagnostico = filas[0]?.tipo === 'diagnostico'
    }
    const racha = esDiagnostico ? null : await anotarIntentoEnLaRacha(userId, passed)

    // 5. Actualizar topic_mastery si la nota aprueba. AK: un diagnóstico no es
    // una nota y no escribe topic_mastery (lo ya guardado no se toca).
    if (!esDiagnostico && aprueba(score)) {
      const topicsArray = Array.isArray(topics) ? topics : [topics]
      
      for (const topic of topicsArray) {
        const topicId = typeof topic === 'string' ? topic : (topic.id || topic)
        const topicName = typeof topic === 'string' ? topic : (topic.name || topic)
        
        // Verificar si ya existe un registro para este tema
        const existing = await sql`
          SELECT id, highest_score, attempts_count FROM topic_mastery
          WHERE user_id = ${userId} AND subject = ${cleanSubject} AND topic_id = ${topicId}
        `
        
        if (existing.length > 0) {
          // Actualizar si el nuevo score es mayor
          const currentHighest = existing[0].highest_score || 0
          if (score > currentHighest) {
            await sql`
              UPDATE topic_mastery
              SET highest_score = ${score}, attempts_count = attempts_count + 1, 
                  last_attempt_at = NOW(), updated_at = NOW()
              WHERE id = ${existing[0].id}
            `
          } else {
            await sql`
              UPDATE topic_mastery
              SET attempts_count = attempts_count + 1, last_attempt_at = NOW(), updated_at = NOW()
              WHERE id = ${existing[0].id}
            `
          }
        } else {
          // Crear nuevo registro
          await sql`
            INSERT INTO topic_mastery (
              user_id, subject, topic_id, topic_name, highest_score, 
              attempts_count, last_attempt_at, created_at, updated_at
            )
            VALUES (
              ${userId}, ${cleanSubject}, ${topicId}, ${topicName}, ${score}, 
              1, NOW(), NOW(), NOW()
            )
          `
        }
      }
    }

    // O2: un tema "a reforzar" sale con 3 aciertos seguidos en ese tema del
    // programa. Nunca lanza: no puede tumbar el guardado del intento.
    await resolverPorAciertos(userId)

    // AI3: «tu alumno practicó». Después de guardar, sin esperar y sin poder romper nada.
    try {
      after(() => avisarQuePractico(quizAttemptId))
    } catch {
      void avisarQuePractico(quizAttemptId)
    }

    debugLog('[v0] Save completed successfully')
    return NextResponse.json({
      success: true,
      quizAttemptId,
      classroomId,
      assignmentId,
      attemptNumber,
      ...(racha !== null ? { racha } : {}),
      message: 'Resultado guardado exitosamente'
    })

  } catch (error) {
    // Un intento que no se guarda es trabajo del alumno perdido; llegaba a
    // Sentry sólo por la integración de consola, sin tags para filtrar.
    captureRouteFailure(error, { endpoint: '/api/quiz/save-result', operation: 'POST' })
    return NextResponse.json(
      { error: 'Error al guardar el resultado', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
