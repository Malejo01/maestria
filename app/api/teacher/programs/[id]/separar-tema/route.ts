import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { cerrarComoFallida, guardAiCall } from '@/lib/ai-guard'
import { sumUsage } from '@/lib/ai-usage'
import { separarTemaLargo } from '@/lib/temas-granulares'
import { dividirParrafosConIA } from '@/lib/dividir-parrafo-server'
import { aplicarSeparacion, validarPedazos, type UnidadGuardada } from '@/lib/separar-guardado'
import { captureRouteFailure } from '@/lib/observability'
import { SEPARAR_EN_TEMAS as T, ERRORES_API, MATERIA_DEL_INSTITUTO } from '@/lib/textos'
import { esMateriaDelInstituto } from '@/lib/materia-del-instituto-server'
import { esIdDeLaBase } from '@/lib/id-valido'
export const dynamic = 'force-dynamic'

/**
 * Ronda T · D2 — "Separar en temas" un tema largo de una materia guardada.
 *
 *   { unidadId, temaId, accion: 'proponer' }            → { pedazos, viaIA }
 *   { unidadId, temaId, accion: 'aplicar', pedazos }    → guarda lo revisado
 *
 * Proponer usa el corte seguro (D1); si no hay, la IA divide sólo ese párrafo
 * (verificado), y eso pasa por el plan y el límite. Aplicar guarda lo que el
 * docente revisó: el primer tema conserva el id original.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const docente = await getTeacherViewer()
  if (!docente) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const programId = Number((await params).id)
  const cuerpo = (await req.json().catch(() => null)) as { unidadId?: unknown; temaId?: unknown; accion?: unknown; pedazos?: unknown } | null
  if (!esIdDeLaBase(programId) || typeof cuerpo?.unidadId !== 'string' || typeof cuerpo?.temaId !== 'string') {
    return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  }

  try {
    // L48-6 (J3): el programa de un curso del instituto no se cambia (tampoco se propone: la IA costaría igual).
    if (await esMateriaDelInstituto(docente.id, programId)) return NextResponse.json({ error: MATERIA_DEL_INSTITUTO.noSeEdita }, { status: 403 })

    const [programa] = (await sql`
      SELECT units FROM teacher_programs WHERE id = ${programId} AND user_id = ${docente.id} AND status = 'active'
    `) as { units: UnidadGuardada[] | null }[]
    if (!programa) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    const unidades = Array.isArray(programa.units) ? programa.units : []
    const tema = unidades.find((u) => u.id === cuerpo.unidadId)?.topics.find((t) => t.id === cuerpo.temaId)
    if (!tema) return NextResponse.json({ error: ERRORES_API.temaNoEncontrado }, { status: 404 })

    if (cuerpo.accion === 'aplicar') {
      const pedazos = validarPedazos(cuerpo.pedazos)
      if (!pedazos) return NextResponse.json({ error: T.pedazosInvalidos }, { status: 400 })
      const nuevas = aplicarSeparacion(unidades, cuerpo.unidadId, cuerpo.temaId, pedazos)!
      await sql`UPDATE teacher_programs SET units = ${JSON.stringify(nuevas)}, updated_at = NOW() WHERE id = ${programId} AND user_id = ${docente.id}`
      return NextResponse.json({ units: nuevas })
    }

    const separado = separarTemaLargo(tema.name)
    if (separado.seguro || separado.pedazos.length > 1) return NextResponse.json({ pedazos: separado.pedazos, viaIA: false })

    const guard = await guardAiCall({ bucket: 'program_extraction', actor: 'docente', uso: 'dividir_parrafo', errorBody: () => ({ pedazos: [tema.name], viaIA: false }) })
    if (!guard.ok) return guard.response
    // LS259: si la IA o el cierre lanzan, la fila no puede quedar «pending» (fail no pisa un cierre ya hecho).
    let divisiones: Awaited<ReturnType<typeof dividirParrafosConIA>>['divisiones']
    try {
      const dividida = await dividirParrafosConIA([tema.name], guard.alRespaldo)
      divisiones = dividida.divisiones
      await guard.finish(sumUsage(...dividida.usos))
    } catch (error) {
      await cerrarComoFallida(guard)
      throw error
    }
    const dividido = divisiones.get(tema.name.replace(/\s+/g, ' ').trim())
    return NextResponse.json({ pedazos: dividido ?? [tema.name], viaIA: Boolean(dividido) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/programs/[id]/separar-tema', operation: 'POST' })
    return NextResponse.json({ error: T.noSePudo }, { status: 500 })
  }
}
