import { cache, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getViewer } from '@/lib/auth-session'
import { viewerParaMateriaDe } from '@/lib/portal-materia-server'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { leerMateriaPersonal } from '@/lib/autodidacta-server'
import { captureRouteFailure } from '@/lib/observability'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { TITULOS } from '@/lib/textos'
import { tituloConNombre } from '@/lib/titulos'

export const dynamic = 'force-dynamic'

/**
 * La materia del que mira, leída una sola vez por pedido (el título y la pantalla la usan). `materia` es null si no hay sesión
 * propia, el id no sirve o falla. LS458 · `noExiste` es true solo cuando alguien con cuenta pidió un id mal formado o una materia
 * que la lectura no devuelve (no existe o es de otra persona: para la lectura es lo mismo); una lectura que falla NO es «no existe».
 */
const materiaDeQuienMira = cache(async (idDeLaRuta: string): Promise<{ materia: Awaited<ReturnType<typeof leerMateriaPersonal>>; noExiste: boolean }> => {
  try {
    const viewer = await getViewer()
    if (viewer) {
      const id = idPositivoDeRuta(idDeLaRuta)
      if (id === null) return { materia: null, noExiste: true }
      // BV5 · Una cuenta pasa siempre; un invitado solo con su materia del portal (con otra cosa es la 404 de siempre).
      const quien = await viewerParaMateriaDe(viewer, id)
      if (!quien) return { materia: null, noExiste: true }
      const materia = await leerMateriaPersonal(viewer.id, id, new Date(), { invitado: quien.portal !== null })
      return { materia, noExiste: materia === null }
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/autodidacta/[id]', operation: 'lectura-inicial' })
  }
  return { materia: null, noExiste: false }
})

/** LS364 · El nombre de la materia en la pestaña, solo para su dueño (la lectura ya verifica de quién es); si no, «Mi materia». */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { materia } = await materiaDeQuienMira((await params).id)
  return { title: tituloConNombre(materia?.nombre, TITULOS.materiaPropia) }
}

/**
 * BL4: lee la materia en el servidor (la misma lectura de `GET /api/autodidacta/[id]`, que
 * ya verifica que la materia sea de quien mira) y se la pasa a la pantalla. Si no hay
 * sesión, el id no es válido, la materia no existe o la lectura falla, no pasa nada:
 * la pantalla la pide desde el navegador como siempre y muestra el error de siempre.
 */
export default async function MateriaLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { materia, noExiste } = await materiaDeQuienMira((await params).id)
  // LS458 · Una materia que no existe o es de otra persona es la 404 de siempre (la misma para las dos), con la barra.
  if (noExiste) notFound()
  return <MateriaInicialProvider materia={materia}>{children}</MateriaInicialProvider>
}
