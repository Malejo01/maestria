import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerOnboardingDocente } from '@/lib/onboarding-docente-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/onboarding
 *
 * En qué hito del onboarding está el docente. Se deduce de sus datos, no de un
 * campo guardado: ver lib/onboarding-docente.ts.
 */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) {
    return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  }

  try {
    return NextResponse.json({ onboarding: await leerOnboardingDocente(teacher.id) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/onboarding', operation: 'GET' })
    return NextResponse.json(
      { error: 'No pudimos leer tu progreso. Probá de nuevo en un momento.' },
      { status: 500 },
    )
  }
}
