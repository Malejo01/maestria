import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { borrarGuardada, editarGuardada, tieneLa061 } from '@/lib/banco-guardadas-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * AP3 · /api/teacher/banco/guardadas/[id]
 *   PATCH  `{ enunciado?, explicacion?, opciones?, correcta? }` → edita SÓLO la copia guardada.
 *   DELETE → la saca del banco.
 * Ninguna de las dos toca `teacher_quizzes`: las tareas ya armadas o mandadas quedan como están.
 */
const cambios = z
  .object({
    enunciado: z.string().max(2000).optional(),
    explicacion: z.string().max(2000).optional(),
    opciones: z.array(z.string().max(500)).max(8).optional(),
    correcta: z.union([z.number(), z.boolean(), z.array(z.number()).max(8), z.array(z.string().max(500)).max(5)]).optional(),
  })
  .strict()

function idDe(texto: string): number | null {
  const n = Number(texto)
  return esIdDeLaBase(n) ? n : null
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'No tenés permiso para hacer esto.' }, { status: 401 })
  const id = idDe((await params).id)
  const datos = cambios.safeParse(await req.json().catch(() => null))
  if (!id || !datos.success || Object.keys(datos.data).length === 0) return NextResponse.json({ error: 'No pudimos entender eso. Revisá lo que cargaste y probá de nuevo.' }, { status: 400 })
  try {
    if (!(await tieneLa061())) return NextResponse.json({ error: 'El banco todavía no está disponible.' }, { status: 503 })
    const r = await editarGuardada(teacher.id, id, datos.data)
    if (r.ok) return NextResponse.json({ pregunta: r.pregunta })
    if (r.motivo === 'no_existe') return NextResponse.json({ error: 'Esa pregunta no está en tu banco.' }, { status: 404 })
    if (r.motivo === 'repetida') return NextResponse.json({ error: 'Ya tenés otra pregunta igual en el banco.' }, { status: 409 })
    return NextResponse.json({ error: 'Con esos cambios la pregunta no queda bien: revisá las opciones y la respuesta.' }, { status: 400 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco/guardadas/[id]', operation: 'PATCH' })
    return NextResponse.json({ error: 'No pudimos guardar el cambio. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'No tenés permiso para hacer esto.' }, { status: 401 })
  const id = idDe((await params).id)
  if (!id) return NextResponse.json({ error: 'No reconocemos esa pregunta. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  try {
    if (!(await tieneLa061())) return NextResponse.json({ error: 'El banco todavía no está disponible.' }, { status: 503 })
    if (!(await borrarGuardada(teacher.id, id))) return NextResponse.json({ error: 'Esa pregunta no está en tu banco.' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco/guardadas/[id]', operation: 'DELETE' })
    return NextResponse.json({ error: 'No pudimos borrar. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
