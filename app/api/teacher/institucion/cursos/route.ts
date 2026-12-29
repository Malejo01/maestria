import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { LARGO_MAXIMO_NOMBRE_DE_CURSO, MAX_CURSOS_ABIERTOS } from '@/lib/cursos-institucion'
import { crearCurso, cursosCerradosDeLaDocente, cursosDeLaDocente, cursosDisponibles, programasParaCurso } from '@/lib/cursos-institucion-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { esIdDeLaBase } from '@/lib/id-valido'
import { puedeDarCursos } from '@/lib/instituciones'
import { miInstitucion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { CURSOS_INSTITUTO as T, INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** El 404 de siempre: sin las llaves, sin ser docente del instituto, un programa de otro instituto: no se distingue. */
const noEncontrado = () => new NextResponse(null, { status: 404 })

const Cuerpo = z.object({ nombre: z.string().trim().min(1).max(LARGO_MAXIMO_NOMBRE_DE_CURSO), programaId: z.number().refine(esIdDeLaBase) }).strict()

/**
 * BZ2 · GET /api/teacher/institucion/cursos — los cursos abiertos y cerrados de la docente y los programas sobre los que puede abrir uno.
 * Sin quién se sumó: eso lo ve solo quien comparte, en el seguimiento (BZ3).
 * Sin las dos variables o sin la 076: 404. Quien no integra un instituto: 404 (la coordinación que da clases sí entra, E11).
 */
export async function GET() {
  if (!(await cursosDisponibles())) return noEncontrado()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  try {
    const mia = await miInstitucion(teacher.id)
    if (!mia || !puedeDarCursos(mia.rol)) return noEncontrado()
    const [cursos, cerrados, programas] = await Promise.all([cursosDeLaDocente(teacher.id), cursosCerradosDeLaDocente(teacher.id), programasParaCurso(teacher.id)])
    return NextResponse.json({ cursos, cerrados, programas })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos', operation: 'GET' })
    return NextResponse.json({ error: T.docente.crear.error }, { status: 500 })
  }
}

/**
 * BZ2 · POST { nombre, programaId } — crea un curso y devuelve el link UNA vez (`token`; en la base queda su hash). El instituto sale de
 * la membresía de quien llama, nunca del pedido: un programa de otro instituto, no publicado o que no es Superior da el mismo 404.
 */
export async function POST(req: Request) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const cuerpo = await leerCuerpoJson(req)
  if (cuerpo === null) return pedidoIlegible()
  const leido = Cuerpo.safeParse(cuerpo)
  if (!leido.success) return NextResponse.json({ error: T.docente.crear.errorNombre }, { status: 400 })
  try {
    const mia = await miInstitucion(teacher.id)
    if (!mia || !puedeDarCursos(mia.rol)) return noEncontrado()
    const r = await crearCurso(teacher.id, mia.id, leido.data.programaId, leido.data.nombre)
    if (!r.ok) {
      if (r.motivo === 'tope') return NextResponse.json({ error: T.docente.crear.tope(MAX_CURSOS_ABIERTOS) }, { status: 409 })
      return noEncontrado()
    }
    // El token va en la respuesta y en ningún otro lado: ni log ni Sentry.
    return NextResponse.json({ id: r.id, token: r.token, slug: r.slug, venceEl: r.venceEl })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/cursos', operation: 'POST' })
    return NextResponse.json({ error: T.docente.crear.error }, { status: 500 })
  }
}
