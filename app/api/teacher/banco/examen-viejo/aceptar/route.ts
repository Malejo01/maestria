import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { registrarLlamadaDeVerificador } from '@/lib/ai-usage'
import { validarPregunta } from '@/lib/banco-guardadas'
import { guardarEnElBanco, tieneLa061 } from '@/lib/banco-guardadas-server'
import { aceptarEnElBanco, MAX_PREGUNTAS_POR_EXAMEN, type EstadoDeVerificacion, type ResultadoDeAceptar } from '@/lib/extraer-preguntas'
import { idModeloPara, modeloPara, verificadorApagado } from '@/lib/modelos-ia'
import { captureRouteFailure } from '@/lib/observability'
import { verificarPregunta } from '@/lib/verificar-pregunta'
import { EXAMEN_VIEJO as T } from '@/lib/textos'

export const runtime = 'nodejs'
export const maxDuration = 60

const cuerpo = z.object({
  materiaId: z.number().int().positive(),
  preguntas: z.array(z.unknown()).min(1).max(MAX_PREGUNTAS_POR_EXAMEN),
})

/**
 * BB1 · POST /api/teacher/banco/examen-viejo/aceptar { materiaId, preguntas }
 * Cada pregunta aceptada se valida, pasa por el verificador de claves y va al banco.
 * Si el verificador dice «mal», se guarda igual, marcada para revisar; si no responde, queda sin verificar.
 * El verificador se anota aparte en `ai_usage_log` y no descuenta del cupo de lectura.
 */
export async function POST(req: Request) {
  const docente = await getTeacherViewer()
  if (!docente) return NextResponse.json({ error: T.errores.soloDocentes }, { status: 403 })
  const datos = cuerpo.safeParse(await req.json().catch(() => null))
  if (!datos.success) return NextResponse.json({ error: T.errores.fallo }, { status: 400 })

  try {
    if (!(await tieneLa061())) return NextResponse.json({ error: T.errores.sinBanco }, { status: 503 })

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
    const verificar = async (pregunta: Record<string, unknown>): Promise<{ estado: EstadoDeVerificacion; motivo?: string }> => {
      if (!modelo) return verificarPregunta(pregunta, {})
      return verificarPregunta(pregunta, {
        modelo,
        alUso: ({ ok, usage }) => {
          anotaciones.push(registrarLlamadaDeVerificador({ userId: docente.id, isGuest: false, model: idDelVerificador, ok, usage }))
        },
      })
    }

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
    return NextResponse.json({ resultados })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco/examen-viejo/aceptar', operation: 'POST' })
    return NextResponse.json({ error: T.errores.fallo }, { status: 500 })
  }
}
