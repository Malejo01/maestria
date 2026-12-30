import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { cambiarSumaEnTotales } from '@/lib/curso-cerrado-server'
import { cambiarConsentimientoDelCurso, cursosDisponibles, salir } from '@/lib/cursos-institucion-server'
import { leerCursoDeLaMateria } from '@/lib/curso-de-la-materia-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { captureRouteFailure } from '@/lib/observability'
import { CURSOS_INSTITUTO as T, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** El mismo 404 para todo lo ajeno: sin las llaves, una materia de otra persona, una materia que no está en un curso. */
const noEncontrado = () => new NextResponse(null, { status: 404 })

/** L40-d · `version`: la del texto que mostró la tarjeta (ausente en un cliente viejo). */
const Cuerpo = z.union([
  z.object({ compartir: z.boolean(), version: z.string().max(60).optional() }).strict(),
  // L59 (O2): la casilla de un curso cerrado.
  z.object({ sumaEnTotales: z.boolean() }).strict(),
])

async function quien(params: Promise<{ id: string }>) {
  const viewer = await getViewer()
  const id = idDeLaBaseDeRuta((await params).id)
  return { viewer: viewer && !viewer.isGuest ? viewer : null, id }
}

/**
 * BZ2 · El curso de una materia y lo que se comparte con la docente. Solo la dueña, y solo cuentas (un invitado nunca tiene curso: 401).
 * GET → { curso: null } | { curso: { nombre, docente, activo, coordina }, compartir, respondio }   (E11: coordina = la docente del curso es la coordinación del instituto, y la alumna lee la variante del consentimiento)   (CI3: + sugerencia = { temas, hasta } de la docente, compartan o no, si hay una vigente con temas de esta materia; CG5: + comoTeVe = la fila que ve la docente, si el curso está abierto y con docente; compartir = lo que se comparte HOY, con la versión actual del texto;
 *   activo = el curso sigue abierto y con docente: si no, solo se puede salir)
 * PUT { compartir, version? } → el consentimiento hacia la docente del curso (su texto lo nombra); 409 `texto_cambio` si la versión leída ya no vale. DELETE → «Salir del curso».
 * PUT { sumaEnTotales } (L59, O2) → en un curso cerrado, seguir o dejar de sumar en los totales que se conservan; 404 si no hay nada que decidir.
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
    if ('sumaEnTotales' in leido.data) {
      const suma = await cambiarSumaEnTotales(viewer.id, id, leido.data.sumaEnTotales)
      return suma === null ? noEncontrado() : NextResponse.json({ sumaEnTotales: suma })
    }
    const r = await cambiarConsentimientoDelCurso(viewer.id, id, leido.data.compartir, leido.data.version)
    if (r === 'ajena' || r === 'sin_curso') return noEncontrado()
    if (r === 'texto_cambio') return NextResponse.json({ error: T.consentimiento.textoCambio, codigo: r }, { status: 409 })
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
