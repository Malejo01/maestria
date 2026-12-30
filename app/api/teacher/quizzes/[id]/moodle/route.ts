import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { esIdDeLaBase } from '@/lib/id-valido'
import { archivoParaMoodle } from '@/lib/moodle-xml'
import { captureRouteFailure } from '@/lib/observability'
import { esDeUnCursoSinPlan } from '@/lib/plan-del-curso-server'
import { planDelPanel } from '@/lib/plan-del-panel-server'
import { MENSAJE_CON_UN_PLAN } from '@/lib/planes'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * L59 (K13) · GET /api/teacher/quizzes/[id]/moodle?formato=xml|gift — el archivo de Moodle de una tarea propia. El plan se mira
 * acá: en el gratis, 402 (salvo lo de un curso del instituto). Si el plan no se puede leer, se exporta (la válvula de siempre).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenVerEsteRecurso }, { status: 403 })

  const quizId = Number((await params).id)
  const formato = new URL(req.url).searchParams.get('formato') === 'gift' ? 'gift' : 'xml'
  if (!esIdDeLaBase(quizId)) return NextResponse.json({ error: ERRORES_API.tareaNoValida }, { status: 400 })

  try {
    const [fila] = (await sql`
      SELECT id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions, pedagogy_context, created_at, updated_at
      FROM teacher_quizzes
      WHERE id = ${quizId} AND user_id = ${teacher.id}
      LIMIT 1
    `) as Record<string, unknown>[]
    if (!fila) return NextResponse.json({ error: ERRORES_API.tareaNoEncontrada }, { status: 404 })

    const { plan } = await planDelPanel(teacher.id, teacher.email ?? null)
    if (!plan.permiteImprimirYMoodle && !(await esDeUnCursoSinPlan(teacher.id, { cuestionarioId: quizId }))) {
      return NextResponse.json({ error: MENSAJE_CON_UN_PLAN }, { status: 402 })
    }
    try {
      return NextResponse.json(archivoParaMoodle(tareaDesdeFila(fila), formato))
    } catch (error) {
      // El XML se valida antes de entregarlo. El porqué va al registro, no a la respuesta (LS351).
      captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]/moodle', operation: 'armar' })
      return NextResponse.json({ error: ERRORES_API.moodleNoLoImportaria }, { status: 422 })
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/[id]/moodle', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosObtenerLaTareaProba }, { status: 500 })
  }
}
