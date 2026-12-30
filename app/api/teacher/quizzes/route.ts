import { leerDocente } from '@/lib/docente-de-quizzes'
import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { sql } from '@/lib/db'
import type { Question, TeacherQuizStatus } from '@/lib/types'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
import { leerTareasDelDocente } from '@/lib/tareas-del-docente-server'
import { captureRouteFailure } from '@/lib/observability'
import { marcarBorrador } from '@/lib/borrador-docente-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { CODIGO_TOPE, errorDeTopesDeCuestionario, TOPES_DOCENTE } from '@/lib/topes-docente'
import { ERRORES_API } from '@/lib/textos'
import { leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import { conIdsUnicos } from '@/lib/ids-de-preguntas'
import { preguntaIncompletaEntre } from '@/lib/pregunta-completa'

export async function GET(req: Request) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ quizzes: [] })
  }
  const userId = teacher.id

  try {
    const { searchParams } = new URL(req.url)
    const rawProgramId = searchParams.get('programId')
    const hasProgramFilter = rawProgramId !== null && rawProgramId.trim().length > 0
    const programId = hasProgramFilter ? Number(rawProgramId) : Number.NaN
    const modeFilter = searchParams.get('mode')
    const createdAfter = searchParams.get('createdAfter')

    if (hasProgramFilter && !esIdDeLaBase(programId)) {
      return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
    }

    // EQB9.1: la lectura (filtros, consulta y «Mandada a…») vive en lib/tareas-del-docente-server.ts, compartida con la página del panel.
    const quizzes = await leerTareasDelDocente(userId, {
      programa: hasProgramFilter ? programId : null,
      subject: searchParams.get('subject'),
      mode: modeFilter,
      createdAfter,
      resumen: searchParams.get('resumen') === '1',
      conMandadas: searchParams.get('mandadas') === '1',
    })
    return NextResponse.json({ quizzes })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLasTareasProba },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenGuardarTareas }, { status: 403 })
  }
  const userId = teacher.id

  try {
    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()

    const teacherProgramId = Number(body?.teacherProgramId)
    // LS404: título y materia, texto y sin caracteres de control (el vacío y el largo siguen más abajo).
    const tituloLeido = leerCampo(body?.title, { max: Infinity })
    const materiaLeida = leerCampo(body?.subjectName, { max: Infinity })
    if (!tituloLeido.ok) return NextResponse.json({ error: mensajeDeCampo(tituloLeido.motivo, TOPES_DOCENTE.titulo) }, { status: 400 })
    if (!materiaLeida.ok) return NextResponse.json({ error: mensajeDeCampo(materiaLeida.motivo, TOPES_DOCENTE.nombreDeMateria) }, { status: 400 })
    const title = tituloLeido.valor
    const subjectName = materiaLeida.valor
    const mode = body?.mode === 'practico'
      ? 'practico'
      : body?.mode === 'mixto'
        ? 'mixto'
        : 'teorico'
    const status = (body?.status === 'pending_share' ? 'pending_share' : 'saved') as TeacherQuizStatus
    const selectedTopics = Array.isArray(body?.selectedTopics) ? body.selectedTopics : []
    // EQB16.1: no entran ids repetidos.
    const questions = conIdsUnicos((Array.isArray(body?.questions) ? body.questions : []) as Question[])
    // LS404: el contexto pedagógico lo arma la pantalla (varias líneas): con tope y sin controles; si no, 400.
    const contextoLeido = body?.pedagogyContext ? leerCampo(body.pedagogyContext, { max: TOPES_DOCENTE.contextoPedagogico, variasLineas: true }) : null
    if (contextoLeido && !contextoLeido.ok) {
      return NextResponse.json({ error: mensajeDeCampo(contextoLeido.motivo, TOPES_DOCENTE.contextoPedagogico) }, { status: 400 })
    }
    const pedagogyContext = contextoLeido?.valor || null

    if (!esIdDeLaBase(teacherProgramId)) {
      return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
    }

    if (!title) {
      return NextResponse.json({ error: ERRORES_API.faltaElTitulo }, { status: 400 })
    }

    if (!subjectName) {
      return NextResponse.json({ error: ERRORES_API.faltaLaMateria }, { status: 400 })
    }

    if (!Array.isArray(selectedTopics) || selectedTopics.length === 0) {
      return NextResponse.json({ error: ERRORES_API.elegiAlMenosUnTema }, { status: 400 })
    }

    if (!Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json({ error: ERRORES_API.generaLasPreguntasAntesDeGuardar }, { status: 400 })
    }

    // LS273: topes de tamaño antes de tocar la base.
    const excedido = errorDeTopesDeCuestionario({ title, selectedTopics, questions })
    if (excedido) return NextResponse.json({ error: excedido, codigo: CODIGO_TOPE }, { status: 400 })

    // L47 · C587: solo un borrador se guarda con preguntas sin terminar.
    const incompleta = body?.borrador === true ? null : preguntaIncompletaEntre(questions)
    if (incompleta) return NextResponse.json({ error: incompleta }, { status: 400 })

    const programRows = await sql`
      SELECT id
      FROM teacher_programs
      WHERE id = ${teacherProgramId} AND user_id = ${userId}
      LIMIT 1
    `

    if (programRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.esaMateriaNoEsTuya }, { status: 403 })
    }

    // L40-c: quien tiene un curso del instituto y el plan vencido genera ahí sin plan, pero no guarda fuera de esas materias.
    // Sin curso del instituto, guardar sigue como siempre.
    if ((await cursosSinPlan(userId)).materias.length > 0) {
      const vencido = await bloqueoParaGenerar(userId, teacher.email ?? null, {}, { curso: { materiaId: teacherProgramId } })
      if (vencido) return vencido
    }

    const rows = await sql`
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
        ${teacherProgramId},
        ${title},
        ${subjectName},
        ${mode},
        ${status},
        ${JSON.stringify(selectedTopics)},
        ${questions.length},
        ${JSON.stringify(questions)},
        ${pedagogyContext},
        NOW(),
        NOW()
      )
      RETURNING id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at
    `

    // AM5: «Primero revisar, después guardar». Con la 058 queda como borrador; sin ella,
    // el cuestionario normal de siempre. Si no se pudo marcar, no queda un cuestionario
    // asignable a medias: se borra y el error sube.
    let borrador = false
    if (body?.borrador === true) {
      try {
        borrador = (await marcarBorrador(Number(rows[0].id), userId, true)) === 'hecho'
      } catch (error) {
        await sql`DELETE FROM teacher_quizzes WHERE id = ${Number(rows[0].id)} AND user_id = ${userId}`
        throw error
      }
    }

    return NextResponse.json({ quiz: { ...rows[0], borrador: borrador ? 'true' : null } })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosGuardarLaTareaProba },
      { status: 500 }
    )
  }
}
