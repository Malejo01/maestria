import { AutodidactaCliente, type AutodidactaInicial } from './autodidacta-cliente'
import { getViewer } from '@/lib/auth-session'
import { leerAutodidacta } from '@/lib/autodidacta-server'
import { leerResumenDeMaterias } from '@/lib/resumen-de-materias-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * Me preparo solo. CH7b (patrón de AQ1): para quien tiene cuenta, la lista de materias y su
 * avance se leen acá, en el servidor, con las mismas funciones que `/api/autodidacta` y
 * `/api/student/materias-progreso`, y la pantalla llega dibujada. Antes mostraba «Armando tu
 * espacio» hasta que el navegador bajaba el JavaScript y hacía los dos pedidos. El invitado no
 * pasa por acá; si una lectura falla, la pantalla cae al camino de siempre (pedirla desde el navegador).
 */
export default async function AutodidactaPage() {
  let inicial: AutodidactaInicial | undefined
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest) {
      const [estado, resumen] = await Promise.all([
        leerAutodidacta(viewer.id),
        // El resumen es opcional: si falla, solo él se pide desde el navegador.
        leerResumenDeMaterias(viewer.id, { detalle: false }).catch((error) => {
          captureRouteFailure(error, { endpoint: '/autodidacta', operation: 'lectura-inicial-resumen' })
          return null
        }),
      ])
      inicial = { estado, resumen: Array.isArray(resumen?.materias) ? resumen.materias : undefined }
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/autodidacta', operation: 'lectura-inicial' })
  }
  return <AutodidactaCliente inicial={inicial} />
}
