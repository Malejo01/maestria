import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerEstadoDePracticaExtra, reservarPracticaExtra } from '@/lib/practica-extra-server'
import { PRACTICA_EXTRA, ERRORES_API } from '@/lib/textos'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { esPantallaDeQuienPide } from '@/lib/duenio-del-pedido-server'

export const dynamic = 'force-dynamic'

/**
 * P4 · "Practicar otra vez con preguntas nuevas" (alumno con cuenta o invitado).
 *   GET  ?asignacion=N → EstadoDePracticaExtra (si el botón aparece, y cuántas quedan hoy)
 *   POST { asignacion, duenio? } → reserva una práctica: { id, classroomId, config, restantes }
 *                          o 429 con el texto del tope.
 * Siempre con el id del viewer.
 */
const idDe = (v: unknown) => {
  const n = Number(v)
  return esIdDeLaBase(n) ? n : null
}

export async function GET(req: Request) {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrarCorto }, { status: 401 })
  const asignacion = idDe(new URL(req.url).searchParams.get('asignacion'))
  if (!asignacion) return NextResponse.json({ error: ERRORES_API.faltaLaTarea }, { status: 400 })
  try {
    return NextResponse.json(await leerEstadoDePracticaExtra(viewer.id, asignacion))
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/practica-extra', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrarCorto }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { asignacion?: unknown; duenio?: unknown } | null
  const asignacion = idDe(cuerpo?.asignacion)
  if (!asignacion) return NextResponse.json({ error: ERRORES_API.faltaLaTarea }, { status: 400 })
  // EQC6.2 · La pantalla de otra persona no le gasta una práctica del día a quien está ahora.
  if (!(await esPantallaDeQuienPide(cuerpo?.duenio, viewer.id))) return NextResponse.json({ error: ERRORES_API.entroOtraPersona, codigo: CODIGO_DE_OTRA_CUENTA }, { status: 409 })
  try {
    const reserva = await reservarPracticaExtra(viewer.id, asignacion)
    if (reserva.ok) return NextResponse.json(reserva)
    if (reserva.estado.motivo === 'tope') {
      return NextResponse.json({ error: PRACTICA_EXTRA.tope, estado: reserva.estado }, { status: 429 })
    }
    return NextResponse.json({ error: PRACTICA_EXTRA.noDisponible, estado: reserva.estado }, { status: 403 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/practica-extra', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosArmarLaPracticaProba }, { status: 500 })
  }
}
