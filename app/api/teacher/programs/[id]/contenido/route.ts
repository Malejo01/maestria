import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { contenidoDeLaMateria } from '@/lib/contenido-de-la-materia-server'
import { esDocenteEnLaBase } from '@/lib/es-docente-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { errorParaLog } from '@/lib/log-seguro'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

/** L43 · C553: cuánto se borra con la materia. Solo lee. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null
  if (!userId) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })

  try {
    if (!(await esDocenteEnLaBase(userId))) {
      return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEliminarMaterias }, { status: 403 })
    }
    const programId = Number((await params).id)
    if (!esIdDeLaBase(programId)) return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })

    const contenido = await contenidoDeLaMateria(programId, userId)
    if (!contenido) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    return NextResponse.json(contenido)
  } catch (error) {
    console.error('No se pudo contar lo que tiene la materia', errorParaLog(error))
    captureRouteFailure(error, { endpoint: '/api/teacher/programs/[id]/contenido', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosEliminarLaMateriaProba }, { status: 500 })
  }
}
