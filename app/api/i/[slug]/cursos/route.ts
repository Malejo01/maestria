import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { cursosDisponibles, sumarse } from '@/lib/cursos-institucion-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { captureRouteFailure } from '@/lib/observability'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

const Cuerpo = z.object({ token: z.string().min(1).max(200) }).strict()

/**
 * BZ2 · POST /api/i/<slug>/cursos { token } — el alumno se suma al curso del link. El token va en el CUERPO (no en la URL de la API) y
 * no se loguea ni va a Sentry (`captureRouteFailure` solo recibe el endpoint). Solo CUENTAS: un invitado recibe 401 («Guardá tu progreso con
 * Google para sumarte»). Link vencido, revocado, de un curso cerrado o que no existe: el mismo 404. Sumarse apaga el consentimiento;
 * reabrir el link de un curso en el que ya está no toca nada.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: T.sumarse.invitado, codigo: 'necesita_cuenta' }, { status: 401 })
  const cuerpo = await leerCuerpoJson(req)
  if (cuerpo === null) return pedidoIlegible()
  const leido = Cuerpo.safeParse(cuerpo)
  if (!leido.success) return noEncontrado()
  const { slug } = await params
  try {
    const r = await sumarse(viewer.id, slug, leido.data.token, viewer.isGuest)
    if (r.ok) return NextResponse.json({ ok: true, materiaId: r.materiaId, curso: r.curso, docente: r.docente, yaEstaba: r.yaEstaba })
    if (r.motivo === 'invitado') return NextResponse.json({ error: T.sumarse.invitado, codigo: 'necesita_cuenta' }, { status: 401 })
    if (r.motivo === 'propio') return NextResponse.json({ error: T.sumarse.esTuCurso }, { status: 409 })
    if (r.motivo === 'tope') return NextResponse.json({ error: T.sumarse.lleno }, { status: 409 })
    return noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/i/[slug]/cursos', operation: 'POST' })
    return NextResponse.json({ error: T.sumarse.error }, { status: 500 })
  }
}
