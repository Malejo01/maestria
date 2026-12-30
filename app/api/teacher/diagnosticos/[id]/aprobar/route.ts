import { NextResponse } from 'next/server'
import { esIdDeLaBase, ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { aprobarYAsignar, leerDiagnostico } from '@/lib/diagnostico-server'
import { bloqueoParaMandar } from '@/lib/planes-server'
import { fueraDelCupoDelGrupo } from '@/lib/fuera-del-cupo-server'
import { ERRORES_API, FUERA_DEL_CUPO } from '@/lib/textos'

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
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const diagnosticoId = Number((await params).id)
  const pedido = pedidoSchema.safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(diagnosticoId) || !pedido.success) {
    return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  }

  try {
    const diagnostico = await leerDiagnostico(teacher.id, diagnosticoId)
    if (!diagnostico) return NextResponse.json({ error: ERRORES_API.diagnosticoNoEsTuyo }, { status: 404 })
    // L59 (K11): aprobar acá es mandar.
    const vencido = await bloqueoParaMandar(teacher.id, teacher.email, { grupoId: diagnostico.classroomId })
    if (vencido) return vencido
    // L59 (O3): a los que quedan fuera del cupo no les llega.
    const fuera = await fueraDelCupoDelGrupo(teacher.id, teacher.email, diagnostico.classroomId)
    const resultado = await aprobarYAsignar({ teacherId: teacher.id, diagnostico, quizId: pedido.data.quizId, ...(fuera ? { fuera } : {}) })
    if (resultado === 'fuera_del_cupo') return NextResponse.json({ error: FUERA_DEL_CUPO.nadie, codigo: 'fueraDelCupo' }, { status: 409 })
    const excluidos = resultado === 'asignado' && fuera && !diagnostico.destinatario ? fuera.userIds.length + fuera.invitacionIds.length : 0
    if (resultado === 'no_es_tuyo') return NextResponse.json({ error: ERRORES_API.eseCuestionarioNoEsDeEste2 }, { status: 404 })
    if (resultado === 'sin_aprobar') {
      return NextResponse.json({ error: ERRORES_API.faltaAprobarElCuestionarioAntesDe }, { status: 409 })
    }
    return NextResponse.json({ ok: true, resultado, ...(excluidos > 0 ? { fueraDelCupo: excluidos } : {}) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/diagnosticos/[id]/aprobar', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosMandarElCuestionarioProba },
      { status: 500 },
    )
  }
}
