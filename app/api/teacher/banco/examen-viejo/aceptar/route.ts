import { NextResponse } from 'next/server'
import { ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { guardAiCall } from '@/lib/ai-guard'
import { getTeacherViewer } from '@/lib/auth-session'
import { registrarLlamadaDeVerificador } from '@/lib/ai-usage'
import { validarPregunta } from '@/lib/banco-guardadas'
import { guardarEnElBanco, tieneLa061 } from '@/lib/banco-guardadas-server'
import { sql } from '@/lib/db'
import { aceptarEnElBanco, MAX_PREGUNTAS_POR_EXAMEN, TIPOS_EXTRAIBLES, type EstadoDeVerificacion, type ResultadoDeAceptar } from '@/lib/extraer-preguntas'
import { idModeloPara, modeloPara, verificadorApagado } from '@/lib/modelos-ia'
import { captureRouteFailure } from '@/lib/observability'
import { verificarPregunta } from '@/lib/verificar-pregunta'
import { verificarExtraida } from '@/lib/verificar-extraida'
import { EXAMEN_VIEJO as T } from '@/lib/textos'

export const runtime = 'nodejs'
export const maxDuration = 60

/** La forma mínima de una pregunta; el esquema completo de la app se aplica después, una por una (`validarPregunta`). */
const pregunta = z
  .object({
    type: z.enum(TIPOS_EXTRAIBLES),
    question: z.string().min(1).max(2000),
    explanation: z.string().max(2000).optional(),
  })
  .passthrough()

const cuerpo = z.object({
  materiaId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE),
  preguntas: z.array(pregunta).min(1).max(MAX_PREGUNTAS_POR_EXAMEN),
})

/**
 * BB1 · POST /api/teacher/banco/examen-viejo/aceptar { materiaId, preguntas }
 * Cada pregunta aceptada se valida, pasa por el verificador de claves y va al banco.
 * Si el verificador dice «mal», se guarda igual, marcada para revisar; si no responde, queda sin verificar.
 * Cupo propio (`importar_banco`): cada pedido son hasta 20 verificaciones. El verificador se anota aparte en `ai_usage_log`.
 */
export async function POST(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return NextResponse.json({ error: T.errores.soloDocentes }, { status: 403 })
  const datos = cuerpo.safeParse(await req.json().catch(() => null))
  if (!datos.success) return NextResponse.json({ error: T.errores.fallo }, { status: 400 })

  try {
    if (!(await tieneLa061())) return NextResponse.json({ error: T.errores.sinBanco }, { status: 503 })
    const [materia] = (await sql`SELECT id FROM teacher_programs WHERE id = ${datos.data.materiaId} AND user_id = ${docente.id} LIMIT 1`) as { id: number }[]
    if (!materia) return NextResponse.json({ error: T.errores.noEsDeVos }, { status: 404 })

    const guard = await guardAiCall({ bucket: 'importar_banco', uso: 'verificar_pregunta', actor: 'docente' })
    if (!guard.ok) return guard.response

    let modelo: ReturnType<typeof modeloPara>['modelo'] | null = null
    if (!verificadorApagado()) {
      try {
        modelo = modeloPara('verificar_pregunta').modelo
      } catch (e) {
        captureRouteFailure(e instanceof Error ? e : new Error(String(e)), { endpoint: '/api/teacher/banco/examen-viejo/aceptar', operation: 'verificador_sin_modelo' })
      }
    }
    const idDelVerificador = modelo ? idModeloPara('verificar_pregunta') : ''
    const anotaciones: Promise<void>[] = []
    const verificar = async (p: Record<string, unknown>): Promise<{ estado: EstadoDeVerificacion; motivo?: string }> => {
      if (!modelo) return verificarPregunta(p, {})
      // Una pregunta extraída de un examen casi nunca trae explicación: sin ella no se evalúa la coherencia (lib/verificar-extraida.ts).
      return verificarExtraida(p, {
        modelo,
        alUso: ({ ok, usage }) => {
          anotaciones.push(registrarLlamadaDeVerificador({ userId: docente.id, isGuest: false, model: idDelVerificador, ok, usage }))
        },
      })
    }

    try {
      const resultados: ResultadoDeAceptar[] = []
      // De a una: el verificador son dos llamadas por pregunta y el tope de guardadas se mira en cada una.
      for (const cruda of datos.data.preguntas) {
        const r = await aceptarEnElBanco(cruda, {
          validar: validarPregunta,
          verificar,
          guardar: (p) => guardarEnElBanco(docente.id, p, { materiaId: datos.data.materiaId }),
        })
        resultados.push(r)
        if (r.estado === 'tope') break
      }
      await Promise.all(anotaciones)
      // El gasto de las verificaciones ya quedó anotado una por una; esta fila sólo cuenta el pedido contra el cupo.
      await guard.finish()
      return NextResponse.json({ resultados })
    } catch (error) {
      await guard.fail()
      throw error
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco/examen-viejo/aceptar', operation: 'POST' })
    return NextResponse.json({ error: T.errores.fallo }, { status: 500 })
  }
}
