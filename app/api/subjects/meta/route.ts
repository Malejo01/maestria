import { getViewer } from '@/lib/auth-session'
import { NextResponse } from 'next/server'
import { resolveSubjectMetaBatch } from '@/lib/subjects'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

const MAX_NAMES = 20

export async function GET(req: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const namesParam = searchParams.get('names') || ''
  const names = namesParam
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .slice(0, MAX_NAMES)

  if (names.length === 0) {
    return NextResponse.json({ subjects: {} })
  }

  try {
    const subjects = await resolveSubjectMetaBatch(names)
    return NextResponse.json({ subjects })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/subjects/meta', operation: 'GET' })
    return NextResponse.json(
      { error: 'No pudimos cargar los datos de las materias. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}
