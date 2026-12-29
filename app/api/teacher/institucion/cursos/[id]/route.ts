import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { alCerrarElCurso } from '@/lib/cierre-de-curso-en-el-plan-server'
import { cerrarCurso, cursosDisponibles, renovarLink } from '@/lib/cursos-institucion-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { CURSOS_INSTITUTO as T, INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

const Cuerpo = z.discriminatedUnion('accion', [z.object({ accion: z.literal('renovar_link') }).strict(), z.object({ accion: z.literal('cerrar') }).strict()])

/** L48-8 (J5) · GET: cuántos alumnos pasan a contar en el plan si se cierra el curso. Ajeno, cerrado o inexistente: 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const id = idPositivoDeRuta((await params).id)
  if (id === null) return noEncontrado()
  try {
    const cuenta = await alCerrarElCurso(teacher.id, teacher.email, id)
    return cuenta ? NextResponse.json(cuenta) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos/[id]', operation: 'GET' })
    return NextResponse.json({ error: T.docente.cerrar.error }, { status: 500 })
  }
}

/**
 * BZ2 · PATCH /api/teacher/institucion/cursos/[id] { accion: 'renovar_link' | 'cerrar' }.
 * `renovar_link` pisa el hash y el vencimiento (el link anterior deja de servir) y devuelve el token UNA vez. `cerrar` suelta a todos
 * los alumnos y cierra el curso. Un curso de otra docente, cerrado o que no existe: el mismo 404.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const id = idPositivoDeRuta((await params).id)
  if (id === null) return noEncontrado()
  const cuerpo = await leerCuerpoJson(req)
  if (cuerpo === null) return pedidoIlegible()
  const leido = Cuerpo.safeParse(cuerpo)
  if (!leido.success) return NextResponse.json({ error: T.docente.link.error }, { status: 400 })
  try {
    if (leido.data.accion === 'cerrar') {
      return (await cerrarCurso(teacher.id, id)) ? NextResponse.json({ ok: true }) : noEncontrado()
    }
    const r = await renovarLink(teacher.id, id)
    return r ? NextResponse.json({ token: r.token, slug: r.slug, venceEl: r.venceEl }) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos/[id]', operation: 'PATCH' })
    return NextResponse.json({ error: leido.data.accion === 'cerrar' ? T.docente.cerrar.error : T.docente.link.error }, { status: 500 })
  }
}
