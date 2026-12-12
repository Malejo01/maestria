import { NextResponse } from 'next/server'
import { esIdDeLaBase, ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { bloqueoIndividual } from '@/lib/planes-server'
import { aprobarPractica, leerReparto } from '@/lib/reparto-practica-server'
import { REPARTO } from '@/lib/textos'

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
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  const { id, repartoId } = await params
  const reparto = Number(repartoId)
  const pedido = pedidoSchema.safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(reparto) || !pedido.success) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })

  try {
    const bloqueo = await bloqueoIndividual(teacher.id, teacher.email)
    if (bloqueo) return bloqueo
    // El grupo de la URL tiene que ser el del reparto (como en generar y deshacer).
    const guardado = await leerReparto(teacher.id, reparto)
    if (!guardado || guardado.classroomId !== Number(id)) return NextResponse.json({ error: REPARTO.errores.noEsTuya }, { status: 404 })
    const resultado = await aprobarPractica(teacher.id, reparto, pedido.data.practicaId)
    switch (resultado) {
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
        return NextResponse.json({ ok: true, resultado })
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reparto/[repartoId]/aprobar', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos mandar la práctica. Probá de nuevo en un momento.' },
      { status: 500 },
    )
  }
}
