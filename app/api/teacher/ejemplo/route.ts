import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { borrarMateriasDeEjemplo, crearMateriaDeEjemplo, ejemploDisponible, ejemplosDelDocente } from '@/lib/materia-de-ejemplo-server'
import { esAreaDeEjemplo } from '@/lib/materias-de-ejemplo'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Ronda V · V2 — La materia de ejemplo del docente.
 *   GET    → { disponible, ejemplos }   (sin la 045, disponible: false)
 *   POST   { area } → el ejemplo creado (o el que ya tenía)
 *   DELETE → borra todo lo de ejemplo del docente
 * No llama a la IA ni cuenta para el plan.
 */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  try {
    const disponible = await ejemploDisponible()
    return NextResponse.json({ disponible, ejemplos: disponible ? await ejemplosDelDocente(teacher.id) : [] })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/ejemplo', operation: 'GET' })
    return NextResponse.json({ disponible: false, ejemplos: [] })
  }
}

export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const area = ((await req.json().catch(() => null)) as { area?: unknown } | null)?.area
  if (!esAreaDeEjemplo(area)) return NextResponse.json({ error: 'Elegí un área' }, { status: 400 })
  try {
    const ejemplo = await crearMateriaDeEjemplo(teacher.id, area)
    if (!ejemplo) return NextResponse.json({ error: ERRORES_API.todaviaNoDisponible }, { status: 409 })
    return NextResponse.json(ejemplo)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/ejemplo', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos crear el ejemplo. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

export async function DELETE() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  try {
    return NextResponse.json({ borradas: await borrarMateriasDeEjemplo(teacher.id) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/ejemplo', operation: 'DELETE' })
    return NextResponse.json({ error: 'No pudimos borrar el ejemplo. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
