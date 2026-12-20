import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { cambiarConsentimientoDelCurso, cursosDisponibles, leerComoTeVeTuDocente, salir, sugerenciaParaLaMateria } from '@/lib/cursos-institucion-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { yaRespondio } from '@/lib/progreso-compartido'
import { leerConsentimiento } from '@/lib/progreso-compartido-server'
import { CURSOS_INSTITUTO as T, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** El mismo 404 para todo lo ajeno: sin las llaves, una materia de otra persona, una materia que no está en un curso. */
const noEncontrado = () => new NextResponse(null, { status: 404 })

const Cuerpo = z.object({ compartir: z.boolean() }).strict()

async function sugerenciaSinRomper(userId: string, materiaId: number) {
  try {
    return await sugerenciaParaLaMateria(userId, materiaId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/curso', operation: 'GET-sugerencia' })
    return null
  }
}

async function quien(params: Promise<{ id: string }>) {
  const viewer = await getViewer()
  const id = idDeLaBaseDeRuta((await params).id)
  return { viewer: viewer && !viewer.isGuest ? viewer : null, id }
}

/**
 * BZ2 · El curso de una materia y lo que se comparte con la docente. Solo la dueña, y solo cuentas (un invitado nunca tiene curso: 401).
 * GET → { curso: null } | { curso: { nombre, docente, activo }, compartir, respondio }   (CI3: + sugerencia = { temas, hasta } de la docente, compartan o no, si hay una vigente con temas de esta materia; CG5: + comoTeVe = la fila que ve la docente, si el curso está abierto y con docente; compartir = lo que se comparte HOY, con la versión actual del texto;
 *   activo = el curso sigue abierto y con docente: si no, solo se puede salir)
 * PUT { compartir } → el consentimiento hacia la docente del curso (su texto lo nombra). DELETE → «Salir del curso».
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await cursosDisponibles())) return noEncontrado()
  const { viewer, id } = await quien(params)
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  if (!id) return noEncontrado()
  try {
    const c = await leerConsentimiento(viewer.id, id)
    if (!c) return noEncontrado()
    if (!c.curso) return NextResponse.json({ curso: null })
    // CG5 · «Así te ve tu docente»: la fila que ve la docente (misma función), también antes de compartir. Sin curso abierto con docente, no hay bloque.
    const comoTeVe = c.curso.activo ? await leerComoTeVeTuDocente(viewer.id, id) : null
    // CI3 · La sugerencia de la docente: del curso a la alumna, sin mirar si comparte. Un fallo acá no tira la tarjeta del curso.
    const sugerencia = c.curso.activo ? await sugerenciaSinRomper(viewer.id, id) : null
    return NextResponse.json({
      curso: { nombre: c.curso.nombre, docente: c.curso.docente, activo: c.curso.activo },
      compartir: c.vigente,
      respondio: yaRespondio(c),
      ...(comoTeVe ? { comoTeVe } : {}),
      ...(sugerencia ? { sugerencia } : {}),
    })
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
