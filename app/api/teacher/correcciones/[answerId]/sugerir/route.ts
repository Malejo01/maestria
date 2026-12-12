import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { guardAiCall } from '@/lib/ai-guard'
import { ensayoDelDocente, guardarSugerencia } from '@/lib/correcciones-server'
import { sugerirCorreccion } from '@/lib/ensayo-ia'
import { captureAiSchemaFailure, captureRouteFailure } from '@/lib/observability'
import type { AiSdkUsage } from '@/lib/ai-usage'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Ronda W · W5 — POST: la IA sugiere la corrección de un ensayo. Se guarda
 * como sugerencia; el alumno no ve nada hasta que el docente confirma.
 * Cuenta en el límite de corrección del docente.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ answerId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const id = Number((await params).answerId)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.noEntendimosLaRespuesta }, { status: 400 })

  let ensayo
  try {
    ensayo = await ensayoDelDocente(teacher.id, id)
  } catch (error) {
    // 409: la migración de las correcciones puede no haber corrido (válvula). LS318: si no es eso, es una falla de verdad y se avisa.
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/[answerId]/sugerir', status: 409, operation: 'ensayoDelDocente' })
    return NextResponse.json({ error: 'La corrección todavía no está disponible' }, { status: 409 })
  }
  if (!ensayo) return NextResponse.json({ error: ERRORES_API.respuestaNoEncontrada }, { status: 404 })
  if (ensayo.rubrica.length === 0) return NextResponse.json({ error: 'La pregunta no tiene rúbrica' }, { status: 422 })

  const guard = await guardAiCall({ bucket: 'grading', actor: 'docente', uso: 'ensayo' })
  if (!guard.ok) return guard.response
  let usage: AiSdkUsage | undefined
  try {
    const sugerencia = await sugerirCorreccion({ ...ensayo, onUsage: (u) => (usage = u), alRespaldo: guard.alRespaldo })
    await guard.finish(usage)
    if (!sugerencia) return NextResponse.json({ error: 'La sugerencia no fue válida' }, { status: 502 })
    await guardarSugerencia(teacher.id, id, sugerencia)
    return NextResponse.json({ sugerencia })
  } catch (error) {
    await guard.fail(usage)
    captureAiSchemaFailure(error, { endpoint: '/api/teacher/correcciones/[answerId]/sugerir', fallback: 'none' })
    return NextResponse.json({ error: 'No pudimos sugerir la corrección. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
