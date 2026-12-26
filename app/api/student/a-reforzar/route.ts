import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { migrarDebilesDelNavegador } from '@/lib/a-reforzar-alumno-server'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * P7 · Los temas "A reforzar" que el navegador guardaba pasan a la base (como
 * la racha en O4). POST `{ debiles }` → `{ migrados, aceptados }`.
 * Siempre con el id del viewer; sólo cuentas (Mi progreso es de quien tiene
 * cuenta).
 *
 * EQC6.5 · El aparato puede ser de dos: cada tema dice de quién es (`duenio`).
 * Entra solo lo de quien pide; sin dueño no entra. El cliente borra del
 * navegador lo de los `aceptados`; lo demás queda para su dueño (y se vuelve a
 * preguntar: un invitado puede pasar a ser esta cuenta más tarde).
 */
export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { debiles?: unknown } | null
  try {
    const conDuenio = (Array.isArray(cuerpo?.debiles) ? cuerpo.debiles.slice(0, 100) : []).filter(
      (d): d is { duenio: string } => typeof (d as { duenio?: unknown } | null)?.duenio === 'string',
    )
    const aceptados: string[] = []
    for (const duenio of new Set(conDuenio.map((d) => d.duenio))) {
      if (await esPantallaDeQuienPide(duenio, viewer.id)) aceptados.push(duenio)
    }
    const migrados = await migrarDebilesDelNavegador(viewer.id, conDuenio.filter((d) => aceptados.includes(d.duenio)))
    return NextResponse.json({ migrados, aceptados })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/a-reforzar', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
