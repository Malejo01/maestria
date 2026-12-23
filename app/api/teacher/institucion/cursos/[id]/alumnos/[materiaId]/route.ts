import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { cursosDisponibles, quitarAlumno } from '@/lib/cursos-institucion-server'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { CURSOS_INSTITUTO as T, INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

/**
 * BZ2 · DELETE /api/teacher/institucion/cursos/[id]/alumnos/[materiaId] — la docente quita a un alumno de SU curso: suelta esa materia
 * (sus resultados siguen siendo suyos). Solo a quienes comparten, que son los únicos que ella ve; a cualquier otra materia, curso ajeno o
 * inexistente: el mismo 404 (no se confirma que alguien está en el curso). El alumno puede volver con el mismo link hasta que se renueve.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; materiaId: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const { id, materiaId } = await params
  const cursoId = idPositivoDeRuta(id)
  const materia = idPositivoDeRuta(materiaId)
  if (cursoId === null || materia === null) return noEncontrado()
  try {
    return (await quitarAlumno(teacher.id, cursoId, materia)) ? NextResponse.json({ ok: true }) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos/[id]/alumnos/[materiaId]', operation: 'DELETE' })
    return NextResponse.json({ error: T.docente.quitar.error }, { status: 500 })
  }
}
