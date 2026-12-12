import { cache, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { getViewer } from '@/lib/auth-session'
import { leerMateriaPersonal } from '@/lib/autodidacta-server'
import { captureRouteFailure } from '@/lib/observability'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { TITULOS } from '@/lib/textos'
import { tituloConNombre } from '@/lib/titulos'

export const dynamic = 'force-dynamic'

/** La materia del que mira, leída una sola vez por pedido (el título y la pantalla la usan). Null si no hay sesión propia, el id no sirve o falla. */
const materiaDeQuienMira = cache(async (idDeLaRuta: string) => {
  try {
    const id = Number(idDeLaRuta)
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && Number.isInteger(id) && id > 0) return await leerMateriaPersonal(viewer.id, id)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/autodidacta/[id]', operation: 'lectura-inicial' })
  }
  return null
})

/** LS364 · El nombre de la materia en la pestaña, solo para su dueño (la lectura ya verifica de quién es); si no, «Mi materia». */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const materia = await materiaDeQuienMira((await params).id)
  return { title: tituloConNombre(materia?.nombre, TITULOS.materiaPropia) }
}

/**
 * BL4: lee la materia en el servidor (la misma lectura de `GET /api/autodidacta/[id]`, que
 * ya verifica que la materia sea de quien mira) y se la pasa a la pantalla. Si no hay
 * sesión, el id no es válido, la materia no existe o la lectura falla, no pasa nada:
 * la pantalla la pide desde el navegador como siempre y muestra el error de siempre.
 */
export default async function MateriaLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const materia = await materiaDeQuienMira((await params).id)
  return <MateriaInicialProvider materia={materia}>{children}</MateriaInicialProvider>
}
