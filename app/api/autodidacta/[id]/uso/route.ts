import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { esIdDeLaBase } from '@/lib/id-valido'
import { viewerParaMateriaDe } from '@/lib/portal-materia-server'
import { cobrarDiagnosticoUnaVez, cobroEsValido, esMateriaPersonalDe } from '@/lib/cobro-del-diagnostico-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * CQ1 (D2) · POST: el alumno respondió la primera pregunta de su diagnóstico: se descuenta UNA vez.
 *
 * El servidor decide todo: el cuerpo trae solo el cobro que él mismo firmó al generar (usuario, materia, tipo y hora).
 * Idempotente: con el mismo cobro, dos pestañas o `/uso` más `resultados` dejan una sola fila (`cobrarDiagnosticoUnaVez`).
 */
const esquema = z.object({ emitidoEn: z.number().int(), firma: z.string().min(1).max(200) })

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  // Una cuenta pasa siempre; un invitado solo con su materia del portal (como `resultados`).
  const quien = await viewerParaMateriaDe(await getViewer(), id)
  if (!quien) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const { viewer } = quien
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  const datos = esquema.safeParse(await req.json().catch(() => null))
  try {
    // Lo ajeno es 404 y no escribe nada (antes de mirar el cuerpo: no se distingue «ajena» de «inexistente»).
    if (!(await esMateriaPersonalDe(viewer.id, id))) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    if (!datos.success || !(await cobroEsValido(viewer.id, id, datos.data))) {
      return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
    }
    const cobrado = await cobrarDiagnosticoUnaVez(viewer.id, id, datos.data.emitidoEn)
    return NextResponse.json({ ok: true, cobrado })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/uso', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
