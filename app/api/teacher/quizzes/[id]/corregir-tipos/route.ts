import { areaDeLaMateria } from '@/lib/area-para-generar-server'
import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { captureRouteFailure } from '@/lib/observability'
import { esIaNoDisponible, respuestaIaNoDisponible } from '@/lib/ia-no-disponible'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import { pedidoDelCursoSinPlan } from '@/lib/plan-del-curso-server'
import { crearGenerarConGemini, proponerCorrecciones } from '@/lib/corregir-tipos-server'
import { coincidenConLasGuardadas } from '@/lib/materia-del-registro-server'
import { correccionPorRegla, preguntasMarcadas } from '@/lib/corregir-tipos'
import type { Question } from '@/lib/types'
import type { AlRespaldo } from '@/lib/modelos-ia'
import { ERRORES_API } from '@/lib/textos'
import { esIdDeLaBase } from '@/lib/id-valido'

export const dynamic = 'force-dynamic'

/**
 * POST /api/teacher/quizzes/[id]/corregir-tipos — N2.
 *
 * Por cada pregunta cuyo tipo no encaja con la consigna (`problemaDeTipo`, M2),
 * una propuesta antes → después: primero la regla determinista, y lo que la
 * regla no puede, el modelo (verificado: sin marcas, mismo tema, y un
 * verdadero o falso con el mismo valor de verdad).
 *
 * NO ESCRIBE NADA. El guardado pasa por el PATCH del cuestionario después de
 * que el docente ve el diálogo y elige qué aplicar (y ese PATCH respeta los
 * intentos ya hechos: copia y mueve las asignaciones).
 *
 * Cuerpo opcional `{ questions }`: desde *Revisar y editar*, las preguntas como
 * están en pantalla (con cambios sin guardar). Sin cuerpo, las guardadas.
 *
 * Cuenta como UNA llamada del bucket `quiz_generation` (lib/ai-rate-limit.ts),
 * aunque corrija varias: es una generación chica. Si la regla alcanza para
 * todas, no se gasta IA ni cuenta.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenCorregirPreguntas }, { status: 403 })

  const quizId = Number((await params).id)
  if (!esIdDeLaBase(quizId)) return NextResponse.json({ error: ERRORES_API.noReconocemosLaTareaDeLaLista }, { status: 400 })

  // LS414: lo que gastó cada reescritura, aunque la ruta termine mal.
  const usos: (AiSdkUsage | undefined)[] = []
  let markFailed: ((usage?: AiSdkUsage) => Promise<void>) | null = null
  try {
    const filas = (await sql`
      SELECT id, questions, subject_name, teacher_program_id FROM teacher_quizzes WHERE id = ${quizId} AND user_id = ${teacher.id} LIMIT 1
    `) as { id: number; questions: Question[]; subject_name?: string | null; teacher_program_id?: number | null }[]
    if (!filas[0]) return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })

    const cuerpo = (await req.json().catch(() => null)) as { questions?: unknown } | null
    // LS289: las preguntas en pantalla tienen tope de cantidad y de peso; si lo pasan se usan las guardadas.
    const enPantalla = Array.isArray(cuerpo?.questions) && cuerpo.questions.length <= 200 && JSON.stringify(cuerpo.questions).length <= 300_000 ? (cuerpo.questions as Question[]) : null
    const preguntas = enPantalla ?? (Array.isArray(filas[0].questions) ? filas[0].questions : [])

    const marcadas = preguntasMarcadas(preguntas)
    if (marcadas.length === 0) return NextResponse.json({ propuestas: [] })

    // Sólo si hay algo que la regla no arregla se pasa por el plan y el límite.
    const paraLaIa = marcadas.filter(({ indice }) => !correccionPorRegla(preguntas[indice]))
    const necesitaIa = paraLaIa.length > 0
    let materia = filas[0].subject_name ?? ''
    // L48 (J2): la materia se anota solo si lo que va a la IA es lo guardado; si no, cuenta en el plan.
    const sonLasGuardadas = coincidenConLasGuardadas(paraLaIa.map(({ indice }) => preguntas[indice]), filas[0].questions)
    let alRespaldo: (AlRespaldo) | undefined
    let finish: ((usage?: AiSdkUsage | null) => Promise<void>) | null = null
    if (necesitaIa) {
      const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email)
      if (bloqueo) {
        // L40-c: en un curso del instituto se corrige igual, solo preguntas de temas del programa y con la materia guardada.
        const temas = paraLaIa.map(({ indice }) => ({ id: preguntas[indice].topic, name: preguntas[indice].topicName }))
        const pedido = { subject: '', subjectUnits: [], topics: temas, mode: '', difficulty: '', previousQuestions: [], carrera: '' }
        const delCurso = sonLasGuardadas && filas[0].teacher_program_id ? await pedidoDelCursoSinPlan(teacher.id, Number(filas[0].teacher_program_id), pedido) : null
        if (!delCurso) return bloqueo
        materia = delCurso.subject
      }
      const guard = await guardAiCall({ bucket: 'quiz_generation', uso: 'corregir_tipos', materiaId: sonLasGuardadas ? filas[0].teacher_program_id : null, errorBody: () => ({ propuestas: [] }) })
      if (!guard.ok) return guard.response
      markFailed = guard.fail
      finish = guard.finish
      alRespaldo = guard.alRespaldo
    }

    // Ronda T · A4: el área de la materia del cuestionario (o la inferida de su nombre).
    const area = await areaDeLaMateria(filas[0].teacher_program_id ?? null, materia)
    const propuestas = await proponerCorrecciones(preguntas, crearGenerarConGemini(alRespaldo), (u) => usos.push(u), area)
    if (finish) await finish(sumUsage(...usos))
    return NextResponse.json({ propuestas })
  } catch (error) {
    if (markFailed) await markFailed(sumUsage(...usos))
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]/corregir-tipos', operation: 'POST', uso: 'corregir_tipos' })
    if (esIaNoDisponible(error)) return respuestaIaNoDisponible({ banco: true })
    return NextResponse.json({ error: ERRORES_API.noPudimosArmarLasCorreccionesProba }, { status: 502 })
  }
}
