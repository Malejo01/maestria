import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { leerAutodidacta } from '@/lib/autodidacta-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Ronda T · E1 — GET: el estado del modo autodidacta (disponible, si declaró
 * ser mayor de 18, sus materias). BO2: ya no hay declaración acá, se pide al pagar.
 * Hace falta una cuenta (no invitado).
 */
async function alumnoConCuenta() {
  const viewer = await getViewer()
  return viewer && !viewer.isGuest ? viewer : null
}

export async function GET() {
  const viewer = await alumnoConCuenta()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  try {
    return NextResponse.json(await leerAutodidacta(viewer.id))
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  }
}
