import { errorParaLog } from '@/lib/log-seguro'
import { textoSeguro } from '@/lib/texto-de-campo'
import { esIdDeLaBase, idDeTextoSchema } from '@/lib/id-valido'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { captureRouteFailure } from '@/lib/observability'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { GENERACION_FALLO, PROGRAMA_PENDIENTE, ERRORES_API } from '@/lib/textos'
import { ErrorTopeDeSalida, esErrorDeParseo, generateQuiz, MARGEN_MINIMO_DE_REINTENTO_MS } from '@/lib/quiz-generation'
import { validarCuestionario } from '@/lib/diagnostico'
import { separarPorTemasPedidos } from '@/lib/diagnostico-resultados'
import { grupoDelDiagnostico, guardarParaAprobar, leerDiagnostico, parametrosDeGeneracion } from '@/lib/diagnostico-server'

export const dynamic = 'force-dynamic'
export const maxDuration = 120
/** LS409b: lo que se le da a la generación entera, con margen para guardar y responder antes del `maxDuration`. */
const PLAZO_DE_GENERACION_MS = 110_000

const pedidoSchema = z.object({
  unidadId: z.string().nullable(),
  // L4: el docente puede cambiar el título antes de generar ("Práctica parcial").
  titulo: textoSeguro({ max: 80 }).optional(),
  temas: z.array(z.object({ id: idDeTextoSchema, preguntas: z.number().int().min(1) })).min(1).max(60),
})

/**
 * POST /api/teacher/diagnosticos/[id]/cuestionarios — { unidadId, temas: [{ id, preguntas }] }
 *
 * J4: genera UN cuestionario del diagnóstico (el reparto lo armó el cliente con
 * lib/diagnostico.ts y acá se vuelve a validar contra el programa), lo guarda
 * como `teacher_quizzes` tipo diagnóstico, SIN asignarlo (AD1): queda sin aprobar
 * hasta que la docente lo apruebe en «Revisá y aprobá» (POST …/aprobar).
 *
 * Cuenta para el tope de cuestionarios del plan como cualquier generación: pasa
 * por `bloqueoParaGenerar` y deja su fila en `ai_usage_log` por el guard.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const diagnosticoId = Number((await params).id)
  const pedido = pedidoSchema.safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(diagnosticoId) || !pedido.success) {
    return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  }

  // LS414: lo que gastó la generación aunque falle (un corte por `length` gasta lo mismo que una que sale bien).
  const usos: (AiSdkUsage | undefined)[] = []
  let marcarFalla: ((usage?: AiSdkUsage) => Promise<void>) | null = null
  try {
    const diagnostico = await leerDiagnostico(teacher.id, diagnosticoId)
    if (!diagnostico) return NextResponse.json({ error: ERRORES_API.diagnosticoNoEsTuyo }, { status: 404 })
    const grupo = await grupoDelDiagnostico(teacher.id, diagnostico)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.laMateriaDelDiagnosticoYaNo }, { status: 404 })

    if (aulaSinPrograma(grupo.unidades)) {
      return NextResponse.json({ error: PROGRAMA_PENDIENTE.bloqueo.generar(grupo.materia) }, { status: 400 })
    }

    const cuestionario = validarCuestionario(pedido.data, grupo.unidades, diagnostico.modo)
    if (!cuestionario) return NextResponse.json({ error: ERRORES_API.eseRepartoNoCorrespondeALa }, { status: 400 })

    const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email, {}, { cuestionario: true, curso: { grupoId: diagnostico.classroomId } })
    if (bloqueo) return bloqueo

    const guard = await guardAiCall({ bucket: 'quiz_generation', nivel: grupo.nivel, actor: 'docente', uso: 'generar_cuestionario', materiaId: grupo.materiaId })
    if (!guard.ok) return guard.response
    marcarFalla = guard.fail

    const parametros = await parametrosDeGeneracion(teacher.id, grupo, cuestionario)
    // AU6b · B2: si la IA devuelve algo que no se puede leer, UN reintento automático
    // en el servidor antes de devolver el error (suele salir a la segunda).
    let resultado: Awaited<ReturnType<typeof generateQuiz>>
    // LS409b: la ruta tiene `maxDuration = 120`; la generación corta a los ~110 s y no abre reintentos sin margen.
    const hasta = Date.now() + PLAZO_DE_GENERACION_MS
    const restante = () => Math.max(0, hasta - Date.now())
    try {
      resultado = await generateQuiz(parametros, (u) => usos.push(u), undefined, { alRespaldo: guard.alRespaldo, plazoMs: restante() })
    } catch (primero) {
      // Sólo un error de lectura (JSON/esquema) se reintenta: un 429, un 402, un corte o la red, no.
      if (!esErrorDeParseo(primero) || restante() < MARGEN_MINIMO_DE_REINTENTO_MS) throw primero
      console.warn('[diagnostico] La generación falló, se reintenta una vez:', errorParaLog(primero))
      resultado = await generateQuiz(parametros, (u) => usos.push(u), undefined, { alRespaldo: guard.alRespaldo, plazoMs: restante() })
    }
    await guard.finish(sumUsage(...usos))
    marcarFalla = null

    if (!resultado.ok || resultado.questions.length === 0) {
      return NextResponse.json(
        { error: resultado.ok ? ERRORES_API.laIaNoDevolvioPreguntas : resultado.message },
        { status: 409 },
      )
    }

    // L4: ninguna pregunta de un tema que no se pidió (uno destildado, que
    // "todavía no vimos"). Se valida acá, contra los temas pedidos: el prompt
    // sólo lo pide.
    const { dentro: preguntas, fuera } = separarPorTemasPedidos(resultado.questions, cuestionario.temas)
    if (fuera.length > 0) {
      console.warn(`[diagnostico] Se descartaron ${fuera.length} preguntas de temas que no se pidieron`)
    }
    if (preguntas.length === 0) {
      return NextResponse.json({ error: ERRORES_API.laIaNoDevolvioPreguntasDe }, { status: 409 })
    }

    const quizId = await guardarParaAprobar({
      teacherId: teacher.id,
      diagnostico,
      materia: grupo.materia,
      etiqueta: grupo.etiqueta,
      cuestionario,
      preguntas,
      titulo: pedido.data.titulo || undefined,
    })
    return NextResponse.json({ quizId, preguntas: preguntas.length, descartadas: fuera.length })
  } catch (error) {
    if (marcarFalla) await marcarFalla(sumUsage(...usos))
    captureRouteFailure(error, { endpoint: '/api/teacher/diagnosticos/[id]/cuestionarios', operation: 'POST' })
    return NextResponse.json(
      { error: esErrorDeParseo(error) || error instanceof ErrorTopeDeSalida ? GENERACION_FALLO.noSePudoArmar : ERRORES_API.noSePudoGenerarEsteCuestionario },
      { status: 502 },
    )
  }
}
