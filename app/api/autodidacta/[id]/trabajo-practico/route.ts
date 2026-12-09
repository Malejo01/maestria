import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { guardarResultado, leerMateriaPersonal, registrarUso } from '@/lib/autodidacta-server'
import { puedeGenerar } from '@/lib/autodidacta'
import { guardAiCall } from '@/lib/ai-guard'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { captureRouteFailure } from '@/lib/observability'
import { generarConsignas, corregirRespuestas } from '@/lib/trabajo-practico-ia'
import { consignasDelPedido, limpiarTemas, porTemaDelTP, revisarRespuestas } from '@/lib/trabajo-practico'
import { AUTODIDACTA, TRABAJO_PRACTICO as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * Tanda BI · BI3 — El trabajo práctico de una materia personal.
 *  POST {accion:'generar', temas}               → las consignas. Cuenta como una práctica del pase.
 *  POST {accion:'corregir', consignas, respuestas} → la devolución por consigna; guarda el resultado
 *       como `practica` con el `por_tema` ponderado (lib/trabajo-practico.ts).
 * Sólo el dueño de la materia; la IA va al tope `autodidacta` del alumno, como el cuestionario.
 */
const esquema = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('generar'), temas: z.array(z.string()).min(1).max(60) }),
  z.object({ accion: z.literal('corregir'), consignas: z.array(z.unknown()).min(2).max(4), respuestas: z.array(z.unknown()).max(4) }),
])

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const id = Number((await params).id)
  const datos = esquema.safeParse(await req.json().catch(() => null))
  if (!Number.isInteger(id) || id <= 0 || !datos.success) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })

  try {
    // Sólo el dueño: leerMateriaPersonal es null si no es suya (o no es personal).
    const materia = await leerMateriaPersonal(viewer.id, id)
    if (!materia) return NextResponse.json({ error: AUTODIDACTA.materiaAjena }, { status: 403 })
    const temasDelPrograma = materia.unidades.flatMap((u) => u.topics.map((t) => t.name))
    const pedido = datos.data

    if (pedido.accion === 'generar') {
      const normal = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
      const delPrograma = new Map(temasDelPrograma.map((t) => [normal(t), t]))
      const temas = limpiarTemas(pedido.temas).flatMap((t) => delPrograma.get(normal(t)) ?? [])
      if (temas.length === 0) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
      if (!puedeGenerar(materia.acceso, 'practica')) return NextResponse.json({ error: AUTODIDACTA.paseNecesario, pase: true }, { status: 402 })
      const guard = await guardAiCall({ bucket: 'autodidacta', uso: 'rubrica_ensayo', nivel: 'Superior' })
      if (!guard.ok) return guard.response
      const usos: (AiSdkUsage | undefined)[] = []
      try {
        const consignas = await generarConsignas({ materia: materia.nombre, area: materia.area, temas, onUsage: (u) => usos.push(u), alRespaldo: guard.alRespaldo })
        await guard.finish(sumUsage(...usos))
        if (!consignas) return NextResponse.json({ error: T.noSePudoArmar }, { status: 409 })
        await registrarUso(viewer.id, id, 'practica')
        return NextResponse.json({ consignas })
      } catch (error) {
        await guard.fail()
        throw error
      }
    }

    const consignas = consignasDelPedido(pedido.consignas, temasDelPrograma)
    if (!consignas) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
    const revisadas = revisarRespuestas(consignas, pedido.respuestas)
    if (!revisadas.respuestas) {
      return NextResponse.json({ error: revisadas.problema === 'larga' ? T.respuestaLarga : revisadas.problema === 'corta' ? T.respuestaCorta : T.faltanRespuestas, consignaId: revisadas.consignaId }, { status: 400 })
    }
    const guard = await guardAiCall({ bucket: 'autodidacta', uso: 'ensayo', nivel: 'Superior' })
    if (!guard.ok) return guard.response
    const usos: (AiSdkUsage | undefined)[] = []
    try {
      const correcciones = await corregirRespuestas({ materia: materia.nombre, area: materia.area, consignas, respuestas: revisadas.respuestas, onUsage: (u) => usos.push(u), alRespaldo: guard.alRespaldo })
      await guard.finish(sumUsage(...usos))
      if (!correcciones) return NextResponse.json({ error: T.noSePudoCorregir }, { status: 502 })
      const porTema = porTemaDelTP(correcciones)
      await guardarResultado(viewer.id, id, 'practica', porTema, null)
      return NextResponse.json({ correcciones, porTema })
    } catch (error) {
      await guard.fail()
      throw error
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/trabajo-practico', operation: 'POST' })
    return NextResponse.json({ error: T.noSePudoCorregir }, { status: 500 })
  }
}
