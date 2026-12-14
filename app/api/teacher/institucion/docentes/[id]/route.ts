import { NextResponse } from 'next/server'
import { esIdDeTexto } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { quitarDocente } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BG2 · DELETE /api/teacher/institucion/docentes/[id] — la coordinación quita a un docente de SU
 * institución. Solo borra la membresía: los cursos y alumnos siguen siendo del docente. Sin
 * MAESTRIA_INSTITUCIONES=1, 404; quien no es coordinación, 404; a la coordinación no se la quita, 409.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const { id } = await params
  if (!esIdDeTexto(id)) return new NextResponse(null, { status: 404 })
  try {
    const resultado = await quitarDocente(teacher.id, id)
    if (resultado === null || resultado === 'no_existe') return new NextResponse(null, { status: 404 })
    if (resultado === 'no_permitido') return NextResponse.json({ error: INSTITUCION.gestion.docentes.noSePuede }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/docentes/[id]', operation: 'quitar' })
    return NextResponse.json({ error: INSTITUCION.gestion.docentes.error }, { status: 500 })
  }
}
