/**
 * POST /api/ayuda/como-hago · AN5 · «¿Cómo hago…?»
 *
 * Body: `{ pregunta: string }` (hasta 300 letras). Sólo docentes. Pasa por
 * `guardAiCall` con el cupo `ayuda` (20 por día por docente, contado en
 * `ai_usage_log`; el uso queda anotado ahí) y responde:
 *
 *   { respuesta, accion: <id del índice> | null, articulo: { slug, titulo } | null, sabe }
 *
 * No cambia ningún dato: sólo lee las guías y consulta a la IA. La acción es un
 * id de lib/como-hago.ts; el cliente saca la ruta y el botón del índice.
 */
import { errorParaLog } from '@/lib/log-seguro'
import { NextResponse } from 'next/server'
import { guardAiCall } from '@/lib/ai-guard'
import { getTeacherViewer } from '@/lib/auth-session'
import { leerGuias } from '@/lib/ayuda-server'
import { articulosDeAyuda } from '@/lib/como-hago'
import { limpiarPregunta, MAX_PREGUNTA, responderComoHago } from '@/lib/como-hago-ia'
import type { AiSdkUsage } from '@/lib/ai-usage'
import { COMO_HAGO } from '@/lib/textos'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return NextResponse.json({ error: COMO_HAGO.soloDocentes }, { status: 403 })

  const cuerpo = (await req.json().catch(() => null)) as { pregunta?: unknown } | null
  const pregunta = limpiarPregunta(cuerpo?.pregunta)
  if (!pregunta) return NextResponse.json({ error: COMO_HAGO.preguntaVacia }, { status: 400 })
  if (pregunta.length > MAX_PREGUNTA) return NextResponse.json({ error: COMO_HAGO.preguntaLarga(MAX_PREGUNTA) }, { status: 400 })

  const guard = await guardAiCall({ bucket: 'ayuda', uso: 'ayuda', actor: 'docente' })
  if (!guard.ok) {
    // El tope de 20 por día: un texto amable en vez del genérico del guard.
    if (guard.response.status === 429) {
      const reintento = guard.response.headers.get('Retry-After')
      return NextResponse.json(
        { error: COMO_HAGO.tope, rateLimited: true },
        { status: 429, headers: reintento ? { 'Retry-After': reintento } : undefined },
      )
    }
    return guard.response
  }

  let usage: AiSdkUsage | undefined
  try {
    const articulos = articulosDeAyuda(await leerGuias())
    const r = await responderComoHago({ pregunta, articulos, alRespaldo: guard.alRespaldo, onUsage: (u) => (usage = u) })
    await guard.finish(usage)
    return NextResponse.json({
      respuesta: r.respuesta,
      accion: r.accion?.id ?? null,
      articulo: r.articulo ? { slug: r.articulo.slug, titulo: r.articulo.titulo } : null,
      sabe: r.sabe,
    })
  } catch (error) {
    await guard.fail(usage)
    console.error('[como-hago] falló la consulta', errorParaLog(error))
    return NextResponse.json({ error: COMO_HAGO.error }, { status: 502 })
  }
}
