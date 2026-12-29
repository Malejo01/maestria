import { tieneLa084 } from '@/lib/fue-diagnostico-server'
import { sql } from '@/lib/db'
import { esIdDeLaBase } from '@/lib/id-valido'
import { idsSinContar } from '@/lib/no-contar'
import { guardaDeMarcas } from '@/lib/no-contar-server'
import { marcarPorEntregaDespues } from '@/lib/hitos-server'
import { laBaseAceptaElTipo } from '@/lib/tipos-moodle-server'
import { esTipoMoodle, payloadDeRespuesta } from '@/lib/tipos-moodle'
import { resolverPorAciertos } from '@/lib/a-reforzar-server'
import { NextResponse, after } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { ASSIGNMENT_STATE_LABEL, assignmentState, canStartAssignment } from '@/lib/classrooms'
import { captureRouteFailure } from '@/lib/observability'
import { puedeEntregarDiagnostico } from '@/lib/diagnostico-alumnos'
import { MIS_GRUPOS, ERRORES_API } from '@/lib/textos'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { conIntentosDeMas } from '@/lib/intentos-de-mas-server'
import { buscarIntentoPrevio, esDuplicado, limpiarClientAttemptId, type IntentoPrevio } from '@/lib/intento-idempotente-server'
import { aprueba } from '@/lib/answer-grading'
import { grupoDeLaPracticaExtra } from '@/lib/practica-extra-server'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'
import { avisarQuePractico } from '@/lib/mail-practico-server'
import { preguntasDeLaTarea, preguntasGuardadas } from '@/lib/tarea-alumno-server'
import { recalcularIntento } from '@/lib/corregir-servidor'
import { leerVeredictoCompleto } from '@/lib/veredicto-corta'
import { materiaPersonalDelAlumno } from '@/lib/materia-personal-server'
import { feedbacksDelIntento, reveladasDelIntento, tieneLa057 } from '@/lib/respuestas-reveladas-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { resultadoDelClienteValido, CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import type { CorreccionDelServidor } from '@/lib/types'
import { CODIGO_TAREA_CAMBIADA } from '@/lib/guardado-pendiente'
import { respuestaSinSesion } from '@/lib/sesion-vencida'

/** Cómo quedó una respuesta, o cómo la mandó el navegador. */
type Quedo = CorreccionDelServidor['preguntas'][string]

/**
 * EQC1.10 · Las cifras guardadas y cada respuesta que quedó distinta de como la mandó el navegador (las que llegaron sin
 * calificar, siempre). La que no se guardó cuenta como error en la nota, salvo que el docente la haya sacado de la tarea
 * mientras se rendía. Sin la clave (AL0).
 */
function correccionPara(
  delCliente: unknown,
  guardadas: ReadonlyMap<string, Quedo>,
  idsDeLaTarea: ReadonlySet<string>,
  cifras: Omit<CorreccionDelServidor, 'preguntas'>,
  sinContar: readonly string[] = [],
): CorreccionDelServidor {
  const enviadas = new Map<string, Quedo>()
  for (const r of Array.isArray(delCliente) ? (delCliente as { questionId?: unknown; gradingStatus?: unknown; isCorrect?: unknown }[]) : []) {
    if (typeof r?.questionId !== 'string') continue
    enviadas.set(r.questionId, r.gradingStatus === 'ungraded' ? 'sin-calificar' : r.isCorrect === true ? 'bien' : 'mal')
  }
  const preguntas: CorreccionDelServidor['preguntas'] = {}
  for (const [id, enviada] of enviadas) {
    const quedo = guardadas.get(id) ?? (idsDeLaTarea.has(id) ? 'mal' : 'quitada')
    if (enviada === 'sin-calificar' || quedo !== enviada) preguntas[id] = quedo
  }
  // EQE5.2: las que no cuentan se dicen todas, las haya respondido o no.
  for (const id of sinContar) preguntas[id] = 'no-cuenta'
  return { ...cifras, preguntas }
}

/**
 * EQC1.10 · La corrección de un intento ya guardado (el reintento de la cola, cuando la primera respuesta se perdió). Solo para
 * su dueño y solo si la base dice que la asignación es de una tarea: en un diagnóstico, con la asignación borrada o ante la duda,
 * nada. Son consultas de este camino: el guardado normal no las hace.
 */
async function correccionGuardada(userId: string, intento: IntentoPrevio, delCliente: unknown): Promise<CorreccionDelServidor | null> {
  if (intento.assignmentId === null) return null
  const [fila] = (await sql`
    SELECT score, correct_answers, total_questions, ungraded_answers
    FROM quiz_attempts
    WHERE id = ${intento.quizAttemptId} AND user_id = ${userId}
  `) as { score: string; correct_answers: number; total_questions: number; ungraded_answers: number | null }[]
  if (!fila) return null
  const [asignacion] = (await sql`
    SELECT COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') AS tipo, q.questions
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.id = ${intento.assignmentId}
  `) as { tipo: string; questions: unknown }[]
  if (asignacion?.tipo !== 'tarea') return null
  const respuestas = (await sql`
    SELECT question_id, is_correct FROM quiz_answers WHERE quiz_attempt_id = ${intento.quizAttemptId}
  `) as { question_id: string; is_correct: boolean | null }[]
  const guardadas = new Map<string, Quedo>(respuestas.map((r) => [r.question_id, r.is_correct === null ? 'sin-calificar' : r.is_correct ? 'bien' : 'mal']))
  const deLaTarea = preguntasGuardadas(asignacion.questions)
  return correccionPara(delCliente, guardadas, new Set(deLaTarea.map((p) => p.id)), {
    nota: Number(fila.score),
    correctas: Number(fila.correct_answers),
    total: Number(fila.total_questions),
    sinCalificar: Number(fila.ungraded_answers ?? 0),
  }, idsSinContar(deLaTarea))
}

/** M1: la respuesta de un intento que ya estaba guardado (reintento del mismo resultado). */
async function respuestaDeIntentoPrevio(userId: string, intento: IntentoPrevio, delCliente: unknown) {
  // El intento ya está guardado: si la corrección no se puede armar, se responde igual, sin ella.
  const correccion = await correccionGuardada(userId, intento, delCliente).catch((error) => {
    captureRouteFailure(error, { endpoint: '/api/quiz/save-result', operation: 'correccionGuardada' })
    return null
  })
  return NextResponse.json({
    success: true,
    quizAttemptId: intento.quizAttemptId,
    classroomId: intento.classroomId,
    assignmentId: intento.assignmentId,
    attemptNumber: intento.attemptNumber,
    duplicado: true,
    ...(correccion ? { correccion } : {}),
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
  /** EQC1.10: 'diagnostico' o 'tarea' (también sin la 027). */
  tipo: string
}

async function resolveAssignmentContext(userId: string, assignmentId: number) {
  const rows = (await sql`
    SELECT a.id, a.classroom_id, a.opens_at, a.due_at, a.max_attempts, c.status AS classroom_status,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
           (SELECT COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') FROM teacher_quizzes q WHERE q.id = a.teacher_quiz_id) AS tipo
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id
    JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = ${userId} AND m.status = 'active'
    WHERE a.id = ${assignmentId}
    LIMIT 1
  `) as AssignmentContextRow[]

  if (rows.length === 0) return { error: ERRORES_API.noEncontramosEsaTareaEnTus, status: 404 as const }

  // AD3a: si la tarea es para varios, su lista (sin la 052 no cambia nada).
  const [row] = (await conIntentosDeMas(await conDestinatarios([rows[0]]), userId)) as AssignmentContextRow[]
  // L0: un intento sobre la asignación individual de otra persona se rechaza.
  if (!visibleParaAlumno(destinatarioDeFila(row as unknown as Record<string, unknown>), userId)) {
    return { error: ERRORES_API.estaTareaEsParaOtroAlumno, status: 403 as const }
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
          return { classroomId: Number(row.classroom_id), assignmentId, attemptNumber: attemptsUsed + 1, esDiagnostico: true }
        }
        return { error: MIS_GRUPOS.seguimiento.cerradoParaEntregar, status: 403 as const }
      }
    }
    return { error: ASSIGNMENT_STATE_LABEL[state], status: 403 as const }
  }

  // EQE6.1: los intentos que le sumó su docente, para el candado del final (que vuelve a leer el tope de la tarea).
  const deMas = Number(row.max_attempts ?? 0) - Number(rows[0].max_attempts ?? 0)
  return { classroomId: Number(row.classroom_id), assignmentId, attemptNumber: attemptsUsed + 1, esTarea: row.tipo === 'tarea', esDiagnostico: row.tipo === 'diagnostico', deMas }
}

export async function POST(req: Request) {
  try {

    // Guests count: they're a real users row, so their attempts, mastery and
    // tips are stored exactly like a signed-in student's.
    const viewer = await getViewer()
    const userId = viewer?.id ?? null

    // EQD4.3 · La ruta es pública (invitados), así que el proxy no le pone «sesión vencida»: la dice ella. Un resultado que trae
    // `duenio` es de alguien que tenía sesión, o la cookie de invitado, y el dispositivo tiene que conservarlo hasta que vuelva.
    // Se contesta sin consultar nada: no dice si ese id existe.
    if (!userId) {
      const sinSesion = await leerCuerpoJson(req)
      if (typeof sinSesion?.duenio === 'string' && sinSesion.duenio) {
        return respuestaSinSesion()
      }
      return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
    }

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    // LS479b · Un resultado que quedó pendiente en este dispositivo lleva el id de su dueño. Si quien lo manda ahora es otra persona
    // (entró otra cuenta en la misma compu), no se guarda a su nombre: 409 y el cliente conserva el pendiente. Sin `duenio` (el
    // pedido normal, en vivo), nada cambia.
    // EQC6.2 · Salvo que ese dueño haya pasado a ser quien manda (invitados juntados, o entró con Google).
    if (!(await esPantallaDeQuienPide(body.duenio, userId))) {
      return NextResponse.json({ error: ERRORES_API.resultadoDeOtraCuenta, codigo: CODIGO_DE_OTRA_CUENTA }, { status: 409 })
    }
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

    // LS365: la forma de lo que manda el cliente se mira antes de tocar la base (400, no un 500 que el cliente reintenta). Una tarea
    // recalcula las cifras; la práctica libre las guarda tal cual, así que ahí se exigen.
    if (!resultadoDelClienteValido(body, { conTarea: esIdDeLaBase(Number(body.assignmentId)) })) return pedidoIlegible()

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
      if (previo.tipo === 'existe') return respuestaDeIntentoPrevio(userId, previo.intento, respuestasDelCliente)
      guardarClientAttemptId = previo.tipo === 'nuevo'
    }

    // Attempts made inside an aula carry the link; free practice doesn't.
    const rawAssignmentId = Number(body?.assignmentId)
    const hasAssignment = esIdDeLaBase(rawAssignmentId)
    // LS298b: una tarea con un id que no puede existir no se guarda como práctica suelta: se avisa (antes llegaba a la base y daba 500).
    if (!hasAssignment && rawAssignmentId > 0) {
      return NextResponse.json({ error: ERRORES_API.noReconocemosLaTarea }, { status: 400 })
    }

    let classroomId: number | null = null
    let assignmentId: number | null = null
    const rawPracticaExtraId = Number(body?.practicaExtraId)
    let practicaExtraId: number | null = esIdDeLaBase(rawPracticaExtraId) ? rawPracticaExtraId : null
    let attemptNumber: number | null = null
    let intentosDeMas = 0
    /** EQC1.10: una tarea que no es diagnóstico (AK) le devuelve al navegador lo que se guardó. */
    let devolverCorreccion = false
    /** EQD1.4: se anota en el intento, que sigue diciendo que fue un diagnóstico aunque el cuestionario se borre. */
    let fueUnDiagnostico = false

    if (hasAssignment) {
      const context = await resolveAssignmentContext(userId, rawAssignmentId)
      if ('error' in context) {
        // EQC11.1: otro envío de este mismo intento pudo guardarse después de la búsqueda de arriba (y gastar el último
        // intento): no es un rechazo. No cambia ninguna regla, solo reconoce lo ya guardado.
        if (clientAttemptId && guardarClientAttemptId) {
          const ganador = await buscarIntentoPrevio(userId, clientAttemptId)
          if (ganador.tipo === 'existe') return respuestaDeIntentoPrevio(userId, ganador.intento, respuestasDelCliente)
        }
        return NextResponse.json({ error: context.error }, { status: context.status })
      }
      classroomId = context.classroomId
      assignmentId = context.assignmentId
      attemptNumber = context.attemptNumber
      intentosDeMas = context.deMas ?? 0
      // Ante la duda, nada (AK): sólo si la base dice que es una tarea. La entrega de un diagnóstico recién cerrado vuelve sin `esTarea`.
      devolverCorreccion = context.esTarea === true
      fueUnDiagnostico = context.esDiagnostico === true
    } else if (practicaExtraId) {
      // P4: una práctica extra de una tarea. No es un intento de la tarea
      // (assignment_id queda NULL): es práctica del grupo de esa tarea. Si la
      // práctica no es de este alumno, o ya tiene intento, se guarda como
      // práctica suelta, sin grupo ni vínculo.
      classroomId = await grupoDeLaPracticaExtra(userId, practicaExtraId)
      if (classroomId === null) practicaExtraId = null
    } else {
      const rawClassroomId = Number(body?.classroomId)
      if (esIdDeLaBase(rawClassroomId)) {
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
    let idsDeLaTarea: ReadonlySet<string> = new Set()
    let sinContar: string[] = []
    if (assignmentId !== null) {
      // LS314 (P3a): las tres lecturas no dependen una de otra: van juntas, no una detrás de otra.
      const tarea = assignmentId
      const intento = attemptNumber ?? 1
      const [preguntas, fijadas, feedbacks] = await Promise.all([
        preguntasDeLaTarea(tarea),
        // 057: lo que /corregir fijó en este intento manda sobre lo que diga el cliente.
        tieneLa057().then((hay) => (hay ? reveladasDelIntento(userId, tarea, intento) : undefined)),
        feedbacksDelIntento(userId, tarea, intento),
      ])
      // Sin preguntas guardadas no hay contra qué corregir: no se toman las cifras del cliente.
      if (preguntas.length === 0) {
        return NextResponse.json({ error: ERRORES_API.noPudimosCorregirEstaTareaVolve }, { status: 400 })
      }
      const recalculado = recalcularIntento(
        preguntas,
        Array.isArray(respuestasDelCliente) ? respuestasDelCliente : [],
        (respuesta, texto) =>
          leerVeredictoCompleto(respuesta.veredicto, { userId, assignmentId: assignmentId as number, questionId: String(respuesta.questionId), texto }),
        fijadas,
        feedbacks,
      )
      // Un cuerpo ilegible es un error; una entrega vacía (se acabó el tiempo, o
      // no respondió nada) se guarda como intento con nota 0, todo sin responder.
      if (recalculado.answers.length === 0 && (!Array.isArray(respuestasDelCliente) || recalculado.ilegibles > 0)) {
        // EQC1.13: si todo lo que contestó son preguntas que ya no están, se dice eso. No se guarda nada: ni intento ni nota.
        const enLaTarea = new Set(preguntas.map((p) => p.id))
        const todasSacadas =
          Array.isArray(respuestasDelCliente) &&
          respuestasDelCliente.every((r: { questionId?: unknown } | null) => typeof r?.questionId === 'string' && !enLaTarea.has(r.questionId))
        if (todasSacadas) {
          return NextResponse.json({ error: ERRORES_API.tuDocenteCambioEstaTarea, codigo: CODIGO_TAREA_CAMBIADA }, { status: 409 })
        }
        return NextResponse.json({ error: ERRORES_API.noPudimosLeerTusRespuestasVolve }, { status: 400 })
      }
      idsDeLaTarea = new Set(preguntas.map((p) => p.id))
      sinContar = idsSinContar(preguntas)
      answers = recalculado.answers
      totalQuestions = recalculado.total
      correctAnswers = recalculado.correctas
      rawUngradedAnswers = recalculado.sinCalificar
      score = recalculado.nota
    }

    // 1. Verificar el usuario en nuestra DB
    // La fila la crea auth.ts al entrar. EQE2.2: si no está, la cuenta se borró y esta es una sesión vieja de otro aparato:
    // no se vuelve a crear.
    // LS493 (P3c de LS309): reservar el id del intento (más abajo se explica por qué) no depende del usuario: sale junto con la comprobación.
    const [existingUser, reservado] = (await Promise.all([
      sql`SELECT id FROM users WHERE id = ${userId}`,
      sql`SELECT nextval(pg_get_serial_sequence('quiz_attempts', 'id'))::int AS id`,
    ])) as [unknown[], { id: number }[]]

    if (existingUser.length === 0) return respuestaSinSesion()

    // 2. Calcular incorrect_answers y passed
    // Las sin calificar se restan explícitamente: `total - correctas` las
    // contaría como errores, que es exactamente el bug que la migración 021
    // viene a cerrar. El cliente manda la cifra; se recuenta igual desde
    // `answers` porque este endpoint no puede confiar en que el número que le
    // llega sea coherente con el detalle que le llega al lado.
    const ungradedFromAnswers = Array.isArray(answers)
      ? answers.filter((a: { gradingStatus?: string; noCuenta?: boolean }) => a?.gradingStatus === 'ungraded' && !(assignmentId !== null && a.noCuenta)).length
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
    // El id se reservó arriba, junto con la comprobación del usuario.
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

    // EQD1.4: aparte del INSERT, como los vínculos de abajo: sin la 084 no se nombra la columna.
    if (fueUnDiagnostico && (await tieneLa084())) {
      consultas.push(sql`UPDATE quiz_attempts SET fue_diagnostico = TRUE WHERE id = ${quizAttemptId}`)
    }

    // BJ7: el intento de una materia de «Me preparo solo» lleva el id de la materia (sólo si es personal y de este alumno,
    // y sólo si no es de una tarea ni de un grupo). Sin la 068, `materiaPersonalDelAlumno` da null y no se escribe nada.
    if (assignmentId === null && classroomId === null) {
      const materiaPersonalId = await materiaPersonalDelAlumno(userId, body?.materiaPersonalId)
      if (materiaPersonalId !== null) {
        consultas.push(sql`UPDATE quiz_attempts SET materia_personal_id = ${materiaPersonalId} WHERE id = ${quizAttemptId}`)
      }
    }

    // Cada respuesta. multiple_choice sigue escribiendo las columnas
    // legacy (options/selected_answer/correct_answer) para no romper lectores
    // existentes; el resto usa answer_payload (ver migracion 013).
    // Ronda T · F2 a F7: sin la 042, un tipo como en Moodle se guarda como
    // respuesta corta (el tipo real viaja en el payload). Se pregunta una vez.
    const tiposMoodle: string[] = [...new Set<string>(answers.map((a: { type?: string }) => String(a.type ?? '')).filter(esTipoMoodle))]
    const tiposSinLugar = new Set<string>()
    for (const tipo of tiposMoodle) if (!(await laBaseAceptaElTipo(tipo))) tiposSinLugar.add(tipo)
    // LS484: se arman las columnas de todas las respuestas y se insertan con UN solo INSERT … unnest (abajo).
    const filas = {
      indices: [] as number[], questionIds: [] as string[], textos: [] as string[], tipos: [] as string[],
      options: [] as (string | null)[], selected: [] as (number | null)[], correct: [] as (number | null)[], payloads: [] as (string | null)[],
      esCorrecta: [] as (boolean | null)[], explicaciones: [] as string[], temas: [] as string[],
    }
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
          // BO3: lo que corrigió la IA y su motivo, para que la docente lo revise.
          ...(answer.correccionIa ? { correccionIa: answer.correccionIa } : {}),
          // EQE2.1: solo si suma una parte (en una tarea lo puso `recalcularIntento`, nunca el cliente).
          ...(answer.gradingStatus !== 'ungraded' && typeof answer.puntaje === 'number' && answer.puntaje > 0 && answer.puntaje < 1 ? { puntaje: answer.puntaje } : {}),
          // Sólo se escribe cuando NO se pudo corregir: la ausencia del campo
          // es "corregida", que es lo que son todas las filas anteriores.
          ...(answer.gradingStatus === 'ungraded'
            ? { gradingStatus: 'ungraded', gradingReason: 'ai_unavailable' }
            : {}),
        })
      }

      // EQE5.2: la marca solo la pone la corrección del servidor (en la práctica no hay «No contar»).
      if (assignmentId !== null && answer.noCuenta === true) answerPayload = JSON.stringify({ ...(answerPayload ? JSON.parse(answerPayload) : {}), noCuenta: true })

      // NULL, no false: en SQL es "desconocido", que es exactamente el caso.
      // Un `WHERE NOT is_correct` futuro las excluye en vez de contarlas como
      // errores — ver el porqué en scripts/021-ungraded-answers.sql.
      const isCorrectColumn = answer.gradingStatus === 'ungraded' ? null : answer.isCorrect

      filas.indices.push(i)
      filas.questionIds.push(answer.questionId || `q-${i}`)
      filas.textos.push(answer.questionText)
      filas.tipos.push(questionType)
      filas.options.push(options)
      filas.selected.push(selectedAnswerColumn ?? null)
      filas.correct.push(correctAnswerColumn ?? null)
      filas.payloads.push(answerPayload)
      filas.esCorrecta.push(isCorrectColumn ?? null)
      filas.explicaciones.push(answer.explanation || '')
      filas.temas.push(answer.topicName || '')
    }
    if (answers.length > 0) {
      // Un solo statement dentro de la misma transacción de siempre. Los arreglos van en paralelo (una posición por
      // respuesta) y se castean explícito; `options` y `answer_payload` viajan como texto y se pasan a jsonb acá
      // (un null del arreglo da NULL, igual que antes). `created_at` sigue siendo NOW().
      consultas.push(sql`
        INSERT INTO quiz_answers (
          quiz_attempt_id, question_index, question_id, question_text, question_type,
          options, selected_answer, correct_answer, answer_payload,
          is_correct, explanation, topic_name, created_at
        )
        SELECT
          ${quizAttemptId}::int, t.question_index, t.question_id, t.question_text, t.question_type,
          t.options::jsonb, t.selected_answer, t.correct_answer, t.answer_payload::jsonb,
          t.is_correct, t.explanation, t.topic_name, NOW()
        FROM unnest(
          ${filas.indices}::int[], ${filas.questionIds}::text[], ${filas.textos}::text[], ${filas.tipos}::text[],
          ${filas.options}::text[], ${filas.selected}::int[], ${filas.correct}::int[], ${filas.payloads}::text[],
          ${filas.esCorrecta}::boolean[], ${filas.explicaciones}::text[], ${filas.temas}::text[]
        ) AS t(
          question_index, question_id, question_text, question_type,
          options, selected_answer, correct_answer, answer_payload,
          is_correct, explanation, topic_name
        )
      `)
    }

    // LS272: el tope de intentos también lo hace cumplir la base. Entre el conteo de arriba y el INSERT, otra entrega del mismo
    // alumno (con otro `clientAttemptId`) podía pasar por el mismo conteo y guardar un intento de más. Un candado por
    // (tarea, alumno) al empezar la transacción hace esperar a la segunda hasta que la primera termine, y la comprobación del final
    // (dividir por cero si ya hay más intentos que el tope) deshace todo si igual se pasó. Un intento legítimo nunca la dispara:
    // `attemptNumber` ya salió de contar con el tope delante.
    if (assignmentId !== null) {
      // LS282: el número del intento también se calcula acá, ya con el candado. El de arriba (`attemptNumber`) salió de un conteo
      // anterior al candado: con un tope de más de uno, dos entregas simultáneas leían el mismo y quedaban dos intentos con el mismo número.
      // Se cuentan los demás intentos (y el mayor número ya usado, por los que no lo tienen) y se suma uno. Va justo después del INSERT.
      consultas.splice(
        1,
        0,
        sql`
          UPDATE quiz_attempts
          SET attempt_number = (
            SELECT GREATEST(COUNT(*), COALESCE(MAX(attempt_number), 0)) + 1
            FROM quiz_attempts o
            WHERE o.assignment_id = ${assignmentId} AND o.user_id = ${userId} AND o.id <> ${quizAttemptId}
          )
          WHERE id = ${quizAttemptId}
          RETURNING attempt_number
        `,
      )
      consultas.unshift(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`tope-de-intentos:${assignmentId}:${userId}`}::text, 0))`)
      // EQE5.2: si mientras se corregía cambió qué preguntas cuentan, no se guarda nada y el reintento corrige de nuevo.
      consultas.push(guardaDeMarcas(assignmentId, sinContar))
      consultas.push(sql`
        SELECT CASE
                 WHEN a.max_attempts IS NOT NULL
                  AND (SELECT COUNT(*) FROM quiz_attempts q WHERE q.assignment_id = a.id AND q.user_id = ${userId}) > a.max_attempts + ${intentosDeMas}::int
                 THEN 1 / (a.max_attempts - a.max_attempts)
               END AS excedido
        FROM classroom_assignments a
        WHERE a.id = ${assignmentId}
      `)
    }

    let resultados: unknown[] = []
    try {
      resultados = (await sql.transaction(consultas)) as unknown[]
    } catch (error) {
      // 22012 = división por cero: la comprobación de arriba. Se pasó del tope por una entrega simultánea.
      if (assignmentId !== null && (error as { code?: string })?.code === '22012') {
        return NextResponse.json({ error: ASSIGNMENT_STATE_LABEL.sin_intentos }, { status: 403 })
      }
      // Dos envíos del mismo resultado al mismo tiempo: el índice único de la
      // 029 frena al segundo, que devuelve el que ganó.
      if (clientAttemptId && guardarClientAttemptId && esDuplicado(error)) {
        const ganador = await buscarIntentoPrevio(userId, clientAttemptId)
        if (ganador.tipo === 'existe') return respuestaDeIntentoPrevio(userId, ganador.intento, respuestasDelCliente)
        return NextResponse.json({ error: ERRORES_API.eseResultadoYaSeGuardoDesde }, { status: 409 })
      }
      throw error
    }

    // LS282: el número que dio la base (el UPDATE va tercero: candado, INSERT, UPDATE). Sin él, el del conteo de antes.
    if (assignmentId !== null) {
      const dado = Number((resultados[2] as { attempt_number?: unknown }[] | undefined)?.[0]?.attempt_number)
      if (esIdDeLaBase(dado)) attemptNumber = dado
    }

    // AO4: la racha ya no se anota (la tabla rachas_alumno queda, sin escribirse).

    // 5. AM12: acá se escribía `topic_mastery`. Ya no: el dominio por tema se
    // deriva de `quiz_attempts` (app/api/quiz/history) y la tabla se retira con
    // la migración 059.

    // O2: un tema "a reforzar" sale con 3 aciertos seguidos en ese tema del
    // programa. Nunca lanza: no puede tumbar el guardado del intento.
    // LS314 (revisor): se espera ANTES de responder. Historial y «Ya lo dominás» leen lo que escribe, y el alumno
    // va ahí apenas guarda: con after() había una carrera. Nunca lanza; si algo se escapara, va a Sentry.
    await resolverPorAciertos(userId).catch((error) =>
      captureRouteFailure(error, { endpoint: '/api/quiz/save-result', operation: 'resolverPorAciertos' }),
    )

    // AI3: «tu alumno practicó». Después de guardar, sin esperar y sin poder romper nada.
    try {
      after(() => avisarQuePractico(quizAttemptId))
      marcarPorEntregaDespues(quizAttemptId) // AW1: primera_entrega y, si se cumple el criterio, activado
    } catch {
      void avisarQuePractico(quizAttemptId)
    }

    return NextResponse.json({
      success: true,
      quizAttemptId,
      classroomId,
      assignmentId,
      attemptNumber,
      ...(devolverCorreccion
        ? { correccion: correccionPara(respuestasDelCliente, new Map((answers as { questionId: string; isCorrect?: boolean; gradingStatus?: string }[]).map((a) => [a.questionId, a.gradingStatus === 'ungraded' ? 'sin-calificar' : a.isCorrect ? 'bien' : 'mal'])), idsDeLaTarea, { nota: score, correctas: correctAnswers, total: totalQuestions, sinCalificar: ungradedAnswers }, sinContar) }
        : {}),
      message: 'Resultado guardado exitosamente'
    })

  } catch (error) {
    // Un intento que no se guarda es trabajo del alumno perdido; llegaba a
    // Sentry sólo por la integración de consola, sin tags para filtrar.
    captureRouteFailure(error, { endpoint: '/api/quiz/save-result', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosGuardarTuResultadoProba },
      { status: 500 }
    )
  }
}
