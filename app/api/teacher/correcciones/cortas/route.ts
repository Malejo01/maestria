import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { cortaDeLaDocente, cortasParaRevisar, revisarCorta } from '@/lib/cortas-revisadas-server'
import { esValoracion, limpiarNota } from '@/lib/cortas-revisadas'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * BO3 · GET: las respuestas cortas de las tareas de la docente que corrigió la IA (o que quedaron sin corregir),
 * primero las que esperan y después las ya revisadas.
 */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'No tenés permiso para hacer esto.' }, { status: 401 })
  try {
    return NextResponse.json({ cortas: await cortasParaRevisar(teacher.id) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/cortas', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer las respuestas para revisar. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

/**
 * BO3 · POST { respuestaId, valoracion: 'bien' | 'mal' | 'parcial', nota? }: la docente cambia (o confirma) la corrección
 * de una respuesta corta y el intento se recalcula. Repetirlo con lo mismo no cambia nada; con otra valoración, la reemplaza.
 * Solo si la respuesta es de un grupo de la docente (si no, 404).
 */
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'No tenés permiso para hacer esto.' }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { respuestaId?: unknown; valoracion?: unknown; nota?: unknown } | null
  const id = Number(cuerpo?.respuestaId)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: 'No pudimos entender esa respuesta. Revisala y probá de nuevo.' }, { status: 400 })
  if (!esValoracion(cuerpo?.valoracion)) return NextResponse.json({ error: 'No pudimos entender esa valoración. Probá de nuevo.' }, { status: 400 })
  try {
    const corta = await cortaDeLaDocente(teacher.id, id)
    if (!corta) return NextResponse.json({ error: 'No encontramos esa respuesta.' }, { status: 404 })
    const resultado = await revisarCorta(teacher.id, corta, cuerpo.valoracion, limpiarNota(cuerpo.nota))
    return NextResponse.json({ ok: true, valoracion: cuerpo.valoracion, ...resultado })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/correcciones/cortas', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos guardar la revisión. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
