import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerRacha, migrarRachaDelNavegador } from '@/lib/racha-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * AO4: DEUDA. La racha se sacó de la interfaz, los avisos y los mails; nadie
 * llama a esta ruta. Queda (con `lib/racha*.ts` y `rachas_alumno`) hasta retirarla:
 * ver docs/deuda-tecnica.md, «Racha».
 *
 * O4 · La racha del viewer (cuenta o invitado), de `rachas_alumno` (032).
 *
 * GET  → `{ racha: number | null }`: null si todavía no tiene fila (o falta la 032).
 * POST `{ delNavegador }` → la primera vez, la racha que tenía el navegador
 *       pasa a la base; si ya había fila, manda la base. Devuelve la que quedó.
 */
export async function GET() {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  try {
    return NextResponse.json({ racha: (await leerRacha(viewer.id))?.racha ?? null })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/racha', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer la racha. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { delNavegador?: unknown } | null
  try {
    return NextResponse.json({ racha: await migrarRachaDelNavegador(viewer.id, cuerpo?.delNavegador) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/racha', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos guardar la racha. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
