import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { confirmarCorreccion, ensayoDelDocente } from '@/lib/correcciones-server'
import { correccionConfirmada } from '@/lib/ensayo'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Ronda W · W5 — POST { criterios, nota, devolucion }: el docente confirma (o
 * cambia) la corrección. Recién ahí el alumno ve la nota y la devolución.
 */
export async function POST(req: Request, { params }: { params: Promise<{ answerId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const id = Number((await params).answerId)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.noEntendimosLaRespuesta }, { status: 400 })
  try {
    const ensayo = await ensayoDelDocente(teacher.id, id)
    if (!ensayo) return NextResponse.json({ error: ERRORES_API.respuestaNoEncontrada }, { status: 404 })
    const correccion = correccionConfirmada(await req.json().catch(() => null), ensayo.rubrica)
    if (!correccion) return NextResponse.json({ error: 'No pudimos entender esa corrección. Revisala y probá de nuevo.' }, { status: 400 })
    await confirmarCorreccion(teacher.id, ensayo, correccion)
    return NextResponse.json({ ok: true, correccion })
  } catch (error) {
    if (esFaltaDeMigracion(error)) {
      return NextResponse.json({ error: 'La corrección todavía no está disponible' }, { status: 409 })
    }
    captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/[answerId]/confirmar', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos guardar la corrección. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
