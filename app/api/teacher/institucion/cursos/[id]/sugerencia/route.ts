import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { MAX_TEMAS_SUGERIDOS } from '@/lib/cursos-institucion'
import { quitarSugerencia, sugerenciaDisponible, sugerirAlCurso } from '@/lib/cursos-institucion-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION, SEGUIMIENTO_CURSO } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const T = SEGUIMIENTO_CURSO.sugerir
const noEncontrado = () => new NextResponse(null, { status: 404 })

/** Solo ids del temario: los nombres los pone el servidor. */
const Cuerpo = z.object({ temas: z.array(z.string().min(1).max(200)).min(1).max(MAX_TEMAS_SUGERIDOS) }).strict()

/**
 * CI3 · PUT /api/teacher/institucion/cursos/[id]/sugerencia { temas: [id, …] } — la docente del curso sugiere hasta 3 temas del programa.
 * DELETE — la quita. Va de la docente al curso: no sale ningún dato de alumnos. Un curso de otra docente, cerrado o inexistente, o sin las
 * llaves y la 077: el mismo 404. El permiso lo da la misma verificación que usa la vista de la docente (el curso es suyo, está abierto,
 * ella sigue en el instituto y el programa cumple), adentro de `sugerirAlCurso` y `quitarSugerencia`.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await sugerenciaDisponible())) return noEncontrado()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const id = idPositivoDeRuta((await params).id)
  if (id === null) return noEncontrado()
  const cuerpo = await leerCuerpoJson(req)
  if (cuerpo === null) return pedidoIlegible()
  const leido = Cuerpo.safeParse(cuerpo)
  if (!leido.success) return NextResponse.json({ error: T.error }, { status: 400 })
  try {
    const r = await sugerirAlCurso(teacher.id, id, leido.data.temas)
    if (r.ok) return NextResponse.json({ sugerencia: r.sugerencia })
    return r.motivo === 'temas_invalidos' ? NextResponse.json({ error: T.error }, { status: 400 }) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos/[id]/sugerencia', operation: 'PUT' })
    return NextResponse.json({ error: T.error }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await sugerenciaDisponible())) return noEncontrado()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const id = idPositivoDeRuta((await params).id)
  if (id === null) return noEncontrado()
  try {
    return (await quitarSugerencia(teacher.id, id)) ? NextResponse.json({ ok: true }) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos/[id]/sugerencia', operation: 'DELETE' })
    return NextResponse.json({ error: T.errorAlQuitar }, { status: 500 })
  }
}
