import { NextResponse } from 'next/server'
import { esIdDeLaBase, ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { captureRouteFailure } from '@/lib/observability'
import { bloqueoIndividual, bloqueoParaGenerar } from '@/lib/planes-server'
import { aulaSinPrograma } from '@/lib/aula-pendiente'
import { PROGRAMA_PENDIENTE, REPARTO, ERRORES_API } from '@/lib/textos'
import { generateQuiz } from '@/lib/quiz-generation'
import { validarCuestionario } from '@/lib/diagnostico'
import { separarPorTemasPedidos } from '@/lib/diagnostico-resultados'
import { grupoPropio } from '@/lib/diagnostico-grupo-server'
import { guardarPracticaParaAprobar, leerReparto, liberarGeneracion, parametrosDePractica, reservarGeneracion } from '@/lib/reparto-practica-server'

export const dynamic = 'force-dynamic'
export const maxDuration = 120
/** LS424: lo que se le da a la generación entera (`maxDuration` menos 10 s para guardar y responder). Corta lo que siga en vuelo y no abre reintentos sin margen. */
const PLAZO_DE_GENERACION_MS = 110_000

const pedidoSchema = z.object({ practicaId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE) })

/**
 * POST /api/teacher/grupos/[id]/reparto/[repartoId]/generar — { practicaId }
 *
 * AD3: genera el cuestionario de UNA práctica del reparto y lo deja «Sin
 * aprobar» (`pending_share`, AC2): nada le llega a ningún alumno hasta que la
 * docente lo apruebe en «Revisá y aprobá». Cuenta para el tope de cuestionarios
 * del plan como cualquier generación (`bloqueoParaGenerar`) y deja su fila en
 * `ai_usage_log` por el guard. Repetirla sobre una práctica ya generada no
 * vuelve a gastar.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; repartoId: string }> }) {
  const inicio = Date.now()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const { id, repartoId } = await params
  const reparto = Number(repartoId)
  const pedido = pedidoSchema.safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(reparto) || !pedido.success) return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })

  // LS414: lo que gastó la generación aunque falle (un corte por `length` gasta lo mismo que una que sale bien).
  const usos: (AiSdkUsage | undefined)[] = []
  let marcarFalla: ((usage?: AiSdkUsage) => Promise<void>) | null = null
  let reservada: number | null = null
  try {
    const guardado = await leerReparto(teacher.id, reparto)
    if (!guardado || guardado.classroomId !== Number(id) || guardado.deshechoEl) {
      return NextResponse.json({ error: ERRORES_API.repartoNoEsTuyo }, { status: 404 })
    }
    const practica = guardado.practicas.find((p) => p.id === pedido.data.practicaId)
    if (!practica) return NextResponse.json({ error: ERRORES_API.esaPracticaNoEsDeEste }, { status: 404 })
    // Ya generada: no se gasta de nuevo.
    if (practica.teacherQuizId !== null) return NextResponse.json({ quizId: practica.teacherQuizId, yaGenerada: true })

    const individual = await bloqueoIndividual(teacher.id, teacher.email, { grupoId: guardado.classroomId })
    if (individual) return individual
    const grupo = await grupoPropio(teacher.id, guardado.classroomId)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.laMateriaDelGrupoYaNo }, { status: 404 })
    if (aulaSinPrograma(grupo.unidades)) {
      return NextResponse.json({ error: PROGRAMA_PENDIENTE.bloqueo.generar(grupo.materia) }, { status: 400 })
    }

    // El plan se vuelve a validar contra el programa (no se confía en lo guardado).
    const plan = validarCuestionario(
      { unidadId: practica.plan.unidadId, temas: practica.plan.temas },
      grupo.unidades,
      practica.plan.unidadId ? 'por_unidad' : 'integral',
    )
    if (!plan) return NextResponse.json({ error: REPARTO.errores.noCorresponde }, { status: 400 })

    const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email, {}, { cuestionario: true, curso: { grupoId: guardado.classroomId } })
    if (bloqueo) return bloqueo

    // Reservar ANTES de gastar: otro pedido a la vez para esta práctica no gasta dos veces.
    if (!(await reservarGeneracion(practica.id))) return NextResponse.json({ error: REPARTO.errores.yaSeEstaArmando }, { status: 409 })
    reservada = practica.id

    const guard = await guardAiCall({ bucket: 'quiz_generation', nivel: grupo.nivel, actor: 'docente', uso: 'generar_cuestionario', materiaId: grupo.materiaId })
    if (!guard.ok) {
      await liberarGeneracion(practica.id)
      return guard.response
    }
    marcarFalla = guard.fail

    const resultado = await generateQuiz(await parametrosDePractica(teacher.id, grupo, plan), (u) => usos.push(u), undefined, { alRespaldo: guard.alRespaldo, plazoMs: Math.max(0, PLAZO_DE_GENERACION_MS - (Date.now() - inicio)) })
    await guard.finish(sumUsage(...usos))
    marcarFalla = null

    if (!resultado.ok || resultado.questions.length === 0) {
      await liberarGeneracion(practica.id)
      return NextResponse.json({ error: resultado.ok ? ERRORES_API.laIaNoDevolvioPreguntas : resultado.message }, { status: 409 })
    }
    const { dentro: preguntas, fuera } = separarPorTemasPedidos(resultado.questions, plan.temas)
    if (preguntas.length === 0) {
      await liberarGeneracion(practica.id)
      return NextResponse.json({ error: ERRORES_API.laIaNoDevolvioPreguntasDe }, { status: 409 })
    }

    const quizId = await guardarPracticaParaAprobar({ teacherId: teacher.id, practicaId: practica.id, grupo, plan, preguntas })
    return NextResponse.json({ quizId, preguntas: preguntas.length, descartadas: fuera.length })
  } catch (error) {
    if (marcarFalla) await marcarFalla(sumUsage(...usos))
    if (reservada !== null) await liberarGeneracion(reservada).catch(() => undefined)
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reparto/[repartoId]/generar', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosGenerarEstaPracticaProba },
      { status: 502 },
    )
  }
}
