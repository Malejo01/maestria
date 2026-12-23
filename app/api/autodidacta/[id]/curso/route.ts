import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { cambiarConsentimientoDelCurso, cursosDisponibles, salir } from '@/lib/cursos-institucion-server'
import { leerCursoDeLaMateria } from '@/lib/curso-de-la-materia-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { CURSOS_INSTITUTO as T, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** El mismo 404 para todo lo ajeno: sin las llaves, una materia de otra persona, una materia que no está en un curso. */
const noEncontrado = () => new NextResponse(null, { status: 404 })

const Cuerpo = z.object({ compartir: z.boolean() }).strict()

async function quien(params: Promise<{ id: string }>) {
  const viewer = await getViewer()
  const id = idDeLaBaseDeRuta((await params).id)
  return { viewer: viewer && !viewer.isGuest ? viewer : null, id }
}

/**
 * BZ2 · El curso de una materia y lo que se comparte con la docente. Solo la dueña, y solo cuentas (un invitado nunca tiene curso: 401).
 * GET → { curso: null } | { curso: { nombre, docente, activo, coordina }, compartir, respondio }   (E11: coordina = la docente del curso es la coordinación del instituto, y la alumna lee la variante del consentimiento)   (CI3: + sugerencia = { temas, hasta } de la docente, compartan o no, si hay una vigente con temas de esta materia; CG5: + comoTeVe = la fila que ve la docente, si el curso está abierto y con docente; compartir = lo que se comparte HOY, con la versión actual del texto;
 *   activo = el curso sigue abierto y con docente: si no, solo se puede salir)
 * PUT { compartir } → el consentimiento hacia la docente del curso (su texto lo nombra). DELETE → «Salir del curso».
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const { viewer, id } = await quien(params)
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  if (!id) return noEncontrado()
  try {
    // CI8 · La misma lectura que hace el layout de la materia en el servidor (lib/curso-de-la-materia-server.ts).
    const lectura = await leerCursoDeLaMateria(viewer.id, id)
    return lectura ? NextResponse.json(lectura) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/curso', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const { viewer, id } = await quien(params)
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  if (!id) return noEncontrado()
  const cuerpo = await leerCuerpoJson(req)
  if (cuerpo === null) return pedidoIlegible()
  const leido = Cuerpo.safeParse(cuerpo)
  if (!leido.success) return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  try {
    const r = await cambiarConsentimientoDelCurso(viewer.id, id, leido.data.compartir)
    if (r === 'ajena' || r === 'sin_curso') return noEncontrado()
    return NextResponse.json({ compartir: r.compartir })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/curso', operation: 'PUT' })
    return NextResponse.json({ error: T.consentimiento.error }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const { viewer, id } = await quien(params)
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  if (!id) return noEncontrado()
  try {
    return (await salir(viewer.id, id)) ? NextResponse.json({ ok: true }) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/curso', operation: 'DELETE' })
    return NextResponse.json({ error: T.consentimiento.error }, { status: 500 })
  }
}
