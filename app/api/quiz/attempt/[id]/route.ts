import { errorParaLog } from '@/lib/log-seguro'
import { getViewer } from '@/lib/auth-session'
import { NextResponse } from 'next/server'
import { intentoDelAlumno } from '@/lib/intento-del-alumno-server'
import { ERRORES_API } from '@/lib/textos'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const viewer = await getViewer()
    const userId = viewer && !viewer.isGuest ? viewer.id : null
    
    if (!userId) {
      return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
    }

    const { id: attemptId } = await params

    const intento = await intentoDelAlumno(userId, attemptId)
    if (!intento) {
      return NextResponse.json({ error: ERRORES_API.intentoNoEncontrado }, { status: 404 })
    }

    return NextResponse.json(intento)

  } catch (error) {
    console.error('[v0] Error fetching attempt details:', errorParaLog(error))
    console.error('[v0] Error details:', error instanceof Error ? error.message : String(error))
    return NextResponse.json(
      { error: ERRORES_API.noPudimosAbrirElIntentoProba },
      { status: 500 }
    )
  }
}
