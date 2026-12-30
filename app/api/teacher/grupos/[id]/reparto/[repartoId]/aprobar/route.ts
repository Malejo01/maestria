import { NextResponse } from 'next/server'
import { esIdDeLaBase, ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { fueraDelCupoDelGrupo } from '@/lib/fuera-del-cupo-server'
import { bloqueoIndividual, bloqueoParaMandar } from '@/lib/planes-server'
import { aprobarPractica, leerReparto } from '@/lib/reparto-practica-server'
import { REPARTO, ERRORES_API, FUERA_DEL_CUPO } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const pedidoSchema = z.object({ practicaId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE) })

/**
 * POST /api/teacher/grupos/[id]/reparto/[repartoId]/aprobar — { practicaId }
 *
 * AD3: la última parte de «Revisá y aprobá» para una práctica del reparto. El
 * cuestionario se generó sin asignar; cuando la docente lo aprueba (la revisión
 * lo deja `saved`), acá se manda SÓLO a los alumnos de esa práctica
 * (`crearTareaParaAlumnos`). 409 si sigue sin aprobar. Repetirla no duplica.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; repartoId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const { id, repartoId } = await params
  const reparto = Number(repartoId)
  const pedido = pedidoSchema.safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(reparto) || !pedido.success) return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })

  try {
    const bloqueo =
      (await bloqueoParaMandar(teacher.id, teacher.email, { grupoId: Number(id) })) ??
      (await bloqueoIndividual(teacher.id, teacher.email, { grupoId: Number(id) }))
    if (bloqueo) return bloqueo
    // El grupo de la URL tiene que ser el del reparto (como en generar y deshacer).
    const guardado = await leerReparto(teacher.id, reparto)
    if (!guardado || guardado.classroomId !== Number(id)) return NextResponse.json({ error: REPARTO.errores.noEsTuya }, { status: 404 })
    // L59 (O3): a los que quedan fuera del cupo no les llega.
    const fuera = await fueraDelCupoDelGrupo(teacher.id, teacher.email, Number(id))
    let excluidos = 0
    const resultado = fuera
      ? await aprobarPractica(teacher.id, reparto, pedido.data.practicaId, { fuera: fuera.userIds, alDejarAfuera: (n) => (excluidos = n) })
      : await aprobarPractica(teacher.id, reparto, pedido.data.practicaId)
    switch (resultado) {
      case 'fuera_del_cupo':
        return NextResponse.json({ error: FUERA_DEL_CUPO.nadie, codigo: 'fueraDelCupo' }, { status: 409 })
      case 'no_es_tuyo':
        return NextResponse.json({ error: REPARTO.errores.noEsTuya }, { status: 404 })
      case 'sin_generar':
        return NextResponse.json({ error: REPARTO.errores.sinGenerar }, { status: 409 })
      case 'sin_aprobar':
        return NextResponse.json({ error: REPARTO.errores.sinAprobar }, { status: 409 })
      case 'sin_alumnos':
        return NextResponse.json({ error: REPARTO.errores.sinAlumnos }, { status: 409 })
      case 'no_se_pudo':
        return NextResponse.json({ error: REPARTO.errores.noSeMando }, { status: 409 })
      default:
        return NextResponse.json({ ok: true, resultado, ...(excluidos > 0 ? { fueraDelCupo: excluidos } : {}) })
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reparto/[repartoId]/aprobar', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosMandarLaPracticaProba },
      { status: 500 },
    )
  }
}
