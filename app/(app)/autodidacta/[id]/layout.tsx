import type { ReactNode } from 'react'
import { getViewer } from '@/lib/auth-session'
import { leerMateriaPersonal } from '@/lib/autodidacta-server'
import { captureRouteFailure } from '@/lib/observability'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'

export const dynamic = 'force-dynamic'

/**
 * BL4: lee la materia en el servidor (la misma lectura de `GET /api/autodidacta/[id]`, que
 * ya verifica que la materia sea de quien mira) y se la pasa a la pantalla. Si no hay
 * sesión, el id no es válido, la materia no existe o la lectura falla, no pasa nada:
 * la pantalla la pide desde el navegador como siempre y muestra el error de siempre.
 */
export default async function MateriaLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  let materia = null
  try {
    const id = Number((await params).id)
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && Number.isInteger(id) && id > 0) materia = await leerMateriaPersonal(viewer.id, id)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/autodidacta/[id]', operation: 'lectura-inicial' })
  }
  return <MateriaInicialProvider materia={materia}>{children}</MateriaInicialProvider>
}
