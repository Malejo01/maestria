import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { PRACTICAS_POR_DIA_DEL_INVITADO } from '@/lib/practica-invitado'
import { gruposConPracticaApagada, practicasQueQuedanAlInvitado } from '@/lib/practica-invitado-server'

export const dynamic = 'force-dynamic'

/**
 * GET /api/student/guest/practica — AG8: lo que el invitado ve de su práctica.
 *
 * Cuántas prácticas le quedan hoy (el tope es el de `guest.quiz_generation` en
 * lib/ai-rate-limit.ts) y en qué grupos suyos el docente apagó la práctica de
 * invitados. Para quien no es invitado no hay nada que mostrar.
 */
export async function GET() {
  const viewer = await getViewer()
  if (!viewer || !viewer.isGuest) return NextResponse.json({ invitado: false })

  try {
    const [quedan, apagados] = await Promise.all([practicasQueQuedanAlInvitado(viewer.id), gruposConPracticaApagada(viewer.id)])
    return NextResponse.json({ invitado: true, quedan, limite: PRACTICAS_POR_DIA_DEL_INVITADO, gruposApagados: apagados })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/guest/practica', operation: 'GET' })
    return NextResponse.json({ invitado: true, quedan: PRACTICAS_POR_DIA_DEL_INVITADO, limite: PRACTICAS_POR_DIA_DEL_INVITADO, gruposApagados: [] })
  }
}
