import { NextResponse } from 'next/server'
import { ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { validarPregunta } from '@/lib/banco-guardadas'
import { guardarEnElBanco, tieneLa061 } from '@/lib/banco-guardadas-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * AP3 · /api/teacher/banco/guardadas
 *   GET  → `{ disponible }`: false sin la migración 061 (la válvula: el botón no aparece).
 *   POST `{ pregunta, quizId?, materiaId? }` → guarda una copia en el banco del docente (idempotente).
 */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  return NextResponse.json({ disponible: await tieneLa061() })
}

const cuerpo = z.object({
  pregunta: z.unknown(),
  quizId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE).optional().nullable(),
  materiaId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE).optional().nullable(),
})

export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const datos = cuerpo.safeParse(await req.json().catch(() => null))
  const pregunta = datos.success ? validarPregunta(datos.data.pregunta) : null
  if (!datos.success || !pregunta) return NextResponse.json({ error: 'La pregunta no es válida.' }, { status: 400 })
  try {
    if (!(await tieneLa061())) return NextResponse.json({ error: ERRORES_API.bancoNoDisponible }, { status: 503 })
    const r = await guardarEnElBanco(teacher.id, pregunta, { quizId: datos.data.quizId, materiaId: datos.data.materiaId })
    if (!r.ok) return NextResponse.json({ error: 'Llegaste al máximo de preguntas guardadas. Borrá alguna para sumar más.' }, { status: 409 })
    return NextResponse.json({ id: r.id, yaEstaba: r.yaEstaba })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco/guardadas', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos guardar en el banco. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
