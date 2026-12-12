import { NextResponse } from 'next/server'
import { esIdDeLaBase, ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { aprobarYAsignar, leerDiagnostico } from '@/lib/diagnostico-server'

export const dynamic = 'force-dynamic'

const pedidoSchema = z.object({ quizId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE) })

/**
 * POST /api/teacher/diagnosticos/[id]/aprobar — { quizId }
 *
 * AD1: la última parte de «Revisá y aprobá» para un diagnóstico. El
 * cuestionario se generó sin asignar; cuando la docente lo aprueba (la
 * revisión lo deja `saved`), acá se asigna: al grupo, o sólo al alumno si el
 * diagnóstico es individual. Antes de eso, nada le llega al alumno.
 *
 * 409 si el cuestionario sigue sin aprobar; 404 si no es de este docente o no
 * es de este diagnóstico. Repetirla no duplica la asignación.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  const diagnosticoId = Number((await params).id)
  const pedido = pedidoSchema.safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(diagnosticoId) || !pedido.success) {
    return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  }

  try {
    const diagnostico = await leerDiagnostico(teacher.id, diagnosticoId)
    if (!diagnostico) return NextResponse.json({ error: 'Ese diagnóstico no es tuyo' }, { status: 404 })
    const resultado = await aprobarYAsignar({ teacherId: teacher.id, diagnostico, quizId: pedido.data.quizId })
    if (resultado === 'no_es_tuyo') return NextResponse.json({ error: 'Ese cuestionario no es de este diagnóstico' }, { status: 404 })
    if (resultado === 'sin_aprobar') {
      return NextResponse.json({ error: 'Falta aprobar el cuestionario antes de mandarlo' }, { status: 409 })
    }
    return NextResponse.json({ ok: true, resultado })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/diagnosticos/[id]/aprobar', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos mandar el cuestionario. Probá de nuevo en un momento.' },
      { status: 500 },
    )
  }
}
