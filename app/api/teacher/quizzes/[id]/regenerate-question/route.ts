import { NextResponse } from 'next/server'
import { preguntasAEvitar } from '@/lib/valoraciones-server'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { registrarLlamadaDeVerificador, sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { idModeloPara, modeloPara, verificadorApagado } from '@/lib/modelos-ia'
import { verificarPregunta } from '@/lib/verificar-pregunta'
import { rehacerVerificada } from '@/lib/rehacer-verificada'
import { captureRouteFailure } from '@/lib/observability'
import { cuerpoIaNoDisponible, esIaNoDisponible } from '@/lib/ia-no-disponible'
import { generateQuiz, type QuizRequestParams } from '@/lib/quiz-generation'
import type { Question, QuestionType } from '@/lib/types'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import { pedidoDelCursoSinPlan } from '@/lib/plan-del-curso-server'
import { pedidoParaElRegistro } from '@/lib/materia-del-registro-server'
import { perfilSinRomper } from '@/lib/fichas-server'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { PROGRAMA_PENDIENTE, REHACER_PREGUNTA, ERRORES_API, ERRORES_API_CON_DATO } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/**
 * POST /api/teacher/quizzes/[id]/regenerate-question
 *
 * Reemplaza UNA pregunta del cuestionario, sin tocar las demás.
 *
 * ─── Por qué existe como ruta y no llamando a /api/generate-quiz ────────────
 *
 * El núcleo ya soporta todo lo necesario: `questionCount` admite 1, y
 * `previousQuestions` es la lista que el prompt marca como "no repitas". Lo que
 * el cliente NO tiene es el contexto: nivel, grado, carrera y las unidades del
 * programa viven en `teacher_programs`, no en el cuestionario. Mandarlos desde
 * el browser significaría confiar en que el cliente los arme bien, y además
 * dejaría al alcance de cualquiera generar con los parámetros que quiera a
 * nombre de un programa ajeno.
 *
 * Acá el servidor los lee de la base, con el cuestionario ya verificado como
 * propio del docente.
 *
 * ─── Costo ──────────────────────────────────────────────────────────────────
 *
 * Medido sobre 128 generaciones reales: un cuestionario de ~20 preguntas sale
 * $0,0115 USD promedio (8.767 tokens de salida). Regenerar una sola cae cerca
 * del piso observado, ~$0,002 — entre 5 y 6 veces más barato, NO veinte: el
 * prompt de entrada (currículum, contexto profesional, reglas) no se achica, y
 * con `previousQuestions` incluso crece. Lo que baja es la salida.
 *
 * Cuenta como una llamada del bucket `quiz_generation`, igual que cualquier
 * otra: el límite protege del volumen, no del tamaño.
 */

interface ProgramRow {
  id: number
  units: { name?: unknown; topics?: { name?: unknown }[] }[]
  nivel: string | null
  grado: string | null
  pedagogy_profile: Record<string, unknown> | null
}

interface QuizRow {
  id: number
  teacher_program_id: number
  subject_name: string
  mode: string
  questions: Question[]
  pedagogy_context: string | null
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenRegenerarPreguntas }, { status: 403 })
  }

  const { id } = await params
  // Plan vencido: solo lectura; en el gratis, cuenta para el tope de cuestionarios (lib/planes.ts).
  // L40-c: si la tarea es de un curso del instituto pasa igual, más abajo, con la materia y los temas guardados en la materia.
  const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email, {}, { cuestionario: true })

  const quizId = Number(id)
  if (!esIdDeLaBase(quizId)) {
    return NextResponse.json({ error: ERRORES_API.noReconocemosLaTareaDeLaLista }, { status: 400 })
  }

  // LS414: lo que gastó cada llamada, aunque la regeneración termine mal.
  const usageParts: (AiSdkUsage | undefined)[] = []
  let markFailed: ((usage?: AiSdkUsage) => Promise<void>) | null = null

  try {
    const body = await req.json().catch(() => ({}))
    const questionIndex = Number(body?.questionIndex)
    // LS289: la nota va al prompt: tope de 1000 caracteres.
    const notaDelDocente = typeof body?.rejectionNote === 'string' ? body.rejectionNote.trim().slice(0, 1000) : ''
    // M2: "Pasar a opción múltiple" desde el aviso de una consigna que no
    // encaja con su tipo. Es la MISMA consigna con opciones, no otra pregunta.
    const convertirA = body?.convertirA === 'multiple_choice' ? ('multiple_choice' as const) : null

    const quizRows = (await sql`
      SELECT id, teacher_program_id, subject_name, mode, questions, pedagogy_context
      FROM teacher_quizzes
      WHERE id = ${quizId} AND user_id = ${teacher.id}
      LIMIT 1
    `) as QuizRow[]

    const quiz = quizRows[0]
    if (!quiz) {
      if (bloqueo) return bloqueo
      return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })
    }

    const questions = Array.isArray(quiz.questions) ? quiz.questions : []
    if (!Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= questions.length) {
      return NextResponse.json(
        { error: ERRORES_API_CON_DATO.preguntaNoExiste(questionIndex) },
        { status: 400 },
      )
    }

    const objetivo = questions[questionIndex]
    const rejectionNote = convertirA
      ? `La consigna «${objetivo.question}» no encaja con su tipo de pregunta. Hacé la MISMA consigna, sobre lo mismo, como opción múltiple: el mismo enunciado (ajustá sólo la redacción si hace falta para que sea una pregunta), 4 opciones y una sola correcta. No cambies de tema ni de caso.`
      : notaDelDocente

    const programRows = (await sql`
      SELECT id, units, nivel, grado, pedagogy_profile
      FROM teacher_programs
      WHERE id = ${quiz.teacher_program_id} AND user_id = ${teacher.id}
      LIMIT 1
    `) as ProgramRow[]

    const program = programRows[0]
    if (!program) {
      return NextResponse.json({ error: ERRORES_API.laMateriaDeLaTareaYa }, { status: 404 })
    }

    // AE3: sin programa no se regenera (la materia está esperando su temario).
    if (aulaSinPrograma(program.units)) {
      return NextResponse.json({ question: null, error: PROGRAMA_PENDIENTE.bloqueo.generar(quiz.subject_name) }, { status: 400 })
    }

    // La carrera vive en `pedagogy_profile.degree` — `teacher_programs` no tiene
    // columna propia (la migración 022 la agregó sólo a `curriculum`). Es el
    // mismo lugar del que la lee `pedagogyProfileToContext`.
    const carrera =
      typeof program.pedagogy_profile?.degree === 'string' ? (program.pedagogy_profile.degree as string) : ''

    let params_: QuizRequestParams = {
      subject: quiz.subject_name,
      subjectUnits: Array.isArray(program.units) ? program.units : [],
      // Mismo tema y mismo tipo que la que se reemplaza: el docente pidió otra
      // pregunta, no otra cosa.
      topics: [{ id: objetivo.topic, name: objetivo.topicName }],
      mode: quiz.mode,
      previousQuestions: questions
        .filter((_, index) => index !== questionIndex)
        .map((question) => ({ question: question.question })),
      pedagogyContext: quiz.pedagogy_context ?? undefined,
      questionCount: 1,
      nivel: program.nivel ?? undefined,
      grado: program.grado ?? undefined,
      carrera,
      difficulty: 'intermedio',
      explicitQuestionTypes: [convertirA ?? (objetivo.type as QuestionType)],
      rejectionNote: rejectionNote || undefined,
      // Ronda T · A4: el área de la materia, del programa.
      teacherProgramId: Number(quiz.teacher_program_id),
      // J3: la pregunta nueva también se parece al examen real del alumno.
      perfilAlumnos: await perfilSinRomper(teacher.id, Number(quiz.teacher_program_id)),
      // O8: "Evitá esto", con los pulgares abajo de esta materia.
      evitar: await preguntasAEvitar(Number(quiz.teacher_program_id)),
    }

    if (bloqueo) {
      const delCurso = await pedidoDelCursoSinPlan(teacher.id, Number(quiz.teacher_program_id), params_)
      if (!delCurso) return bloqueo
      params_ = delCurso
    }
    // L48 (J2): con una nota (texto libre que llega al modelo) un curso del instituto no se anota, y cuenta en el plan.
    const registro = await pedidoParaElRegistro(teacher.id, params_, { conTextoLibre: Boolean(params_.rejectionNote) })
    params_ = registro.params

    const guard = await guardAiCall({
      bucket: 'quiz_generation',
      uso: 'generar_cuestionario',
      nivel: program.nivel ?? undefined,
      materiaId: registro.materiaId,
      errorBody: () => ({ question: null }),
    })
    if (!guard.ok) return guard.response
    markFailed = guard.fail

    // LS3: la clave nueva pasa por el verificador (uso `verificar_pregunta`, que se anota aparte y no
    // descuenta del tope del docente). `MAESTRIA_MODELO_VERIFICAR_PREGUNTA=ninguno` lo apaga.
    let modeloVerificador: ReturnType<typeof modeloPara>['modelo'] | null = null
    if (!verificadorApagado()) {
      try {
        modeloVerificador = modeloPara('verificar_pregunta').modelo
      } catch (errorDelModelo) {
        // Sin modelo no se verifica (la pregunta sale como antes), pero queda dicho.
        modeloVerificador = null
        captureRouteFailure(errorDelModelo instanceof Error ? errorDelModelo : new Error(String(errorDelModelo)), {
          endpoint: '/api/teacher/quizzes/[id]/regenerate-question',
          operation: 'verificador_sin_modelo',
        })
      }
    }
    const idDelVerificador = modeloVerificador ? idModeloPara('verificar_pregunta') : ''
    const anotaciones: Promise<void>[] = []

    const resultadoDeRehacer = await rehacerVerificada<Question>({
      generar: async () => {
        const r = await generateQuiz(params_, (usage) => usageParts.push(usage), undefined, { alRespaldo: guard.alRespaldo })
        if (!r.ok || r.questions.length === 0) {
          return { ok: false as const, mensaje: r.ok ? 'La IA no devolvió ninguna pregunta.' : r.message }
        }
        return { ok: true as const, pregunta: r.questions[0] as unknown as Question }
      },
      verificar: modeloVerificador
        ? async (pregunta) => {
            // Si el verificador lanza, la pregunta sigue como «sin verificar».
            try {
              return await verificarPregunta(pregunta, {
                modelo: modeloVerificador,
                alUso: ({ ok, usage }) => {
                  anotaciones.push(registrarLlamadaDeVerificador({ userId: teacher.id, isGuest: false, model: idDelVerificador, ok, usage }))
                },
              })
            } catch {
              return { estado: 'sin_verificar' as const, motivo: 'el verificador falló' }
            }
          }
        : null,
    })
    await Promise.all(anotaciones)

    await guard.finish(sumUsage(...usageParts))

    if (resultadoDeRehacer.tipo === 'sin_pregunta') {
      return NextResponse.json({ question: null, error: resultadoDeRehacer.mensaje }, { status: 409 })
    }
    if (resultadoDeRehacer.tipo === 'clave_dudosa') {
      return NextResponse.json({ question: null, error: REHACER_PREGUNTA.claveDudosa }, { status: 409 })
    }

    // Se conserva el id de la pregunta vieja a propósito: el cuestionario no se
    // reordena ni se renumera por reemplazar una, y cualquier cosa que apunte a
    // esa posición sigue apuntando a lo mismo.
    const nueva = {
      ...resultadoDeRehacer.pregunta,
      id: objetivo.id,
      origin: 'ai_regenerada' as const,
      ...(notaDelDocente ? { rejectionNote: notaDelDocente } : {}),
    }

    // NO se guarda acá. El docente tiene que poder mirar la pregunta nueva y
    // decidir: si esta ruta escribiera, rechazar la regeneración sería otro
    // pedido a Gemini. El guardado pasa por el PATCH del cuestionario, que es
    // el único camino de escritura.
    return NextResponse.json({ question: nueva, ...(resultadoDeRehacer.sinVerificar ? { sinVerificar: true } : {}) })
  } catch (error) {
    if (markFailed) await markFailed(sumUsage(...usageParts))

    captureRouteFailure(error instanceof Error ? error : new Error(String(error)), {
      endpoint: '/api/teacher/quizzes/[id]/regenerate-question',
      operation: 'POST',
      uso: 'generar_cuestionario',
    })

    // BA3: la IA no responde: mensaje claro, con el banco como alternativa.
    if (esIaNoDisponible(error)) return NextResponse.json({ question: null, ...cuerpoIaNoDisponible({ banco: true }) }, { status: 503 })

    return NextResponse.json(
      {
        question: null,
        error: ERRORES_API.noPudimosRegenerarLaPreguntaVolve,
      },
      { status: 502 },
    )
  }
}
