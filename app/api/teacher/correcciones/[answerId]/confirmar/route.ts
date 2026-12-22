import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { confirmarCorreccion, ensayoDelDocente } from '@/lib/correcciones-server'
import { correccionConfirmada, excedeLaDevolucion, LARGO_MAXIMO_DEVOLUCION } from '@/lib/ensayo'
import { mensajeDeCampo } from '@/lib/texto-de-campo'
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
    const cuerpo = await req.json().catch(() => null)
    // LS413: una devolución más larga que el tope se avisa; antes se cortaba sin decirlo.
    if (excedeLaDevolucion(cuerpo)) return NextResponse.json({ error: mensajeDeCampo('largo', LARGO_MAXIMO_DEVOLUCION) }, { status: 400 })
    const correccion = correccionConfirmada(cuerpo, ensayo.rubrica)
    if (!correccion) return NextResponse.json({ error: ERRORES_API.noPudimosEntenderEsaCorreccionRevisala }, { status: 400 })
    const intento = await confirmarCorreccion(teacher.id, ensayo, correccion)
    // La nota que quedó en el intento (la que ve el alumno), para decirla en el aviso.
    return NextResponse.json({ ok: true, correccion, nota: intento?.score ?? null })
  } catch (error) {
    if (esFaltaDeMigracion(error)) {
      return NextResponse.json({ error: ERRORES_API.laCorreccionTodaviaNoEstaDisponible }, { status: 409 })
    }
    captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/[answerId]/confirmar', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarLaCorreccionProba }, { status: 500 })
  }
}
