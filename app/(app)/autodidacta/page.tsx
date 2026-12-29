import { redirect } from 'next/navigation'
import { AutodidactaCliente, type AutodidactaInicial } from './autodidacta-cliente'
import { getViewer } from '@/lib/auth-session'
import { leerAutodidacta } from '@/lib/autodidacta-server'
import { paraRepasarHoy } from '@/lib/repaso-server'
import { leerResumenDeMaterias } from '@/lib/resumen-de-materias-server'
import { captureRouteFailure } from '@/lib/observability'
import { materiasQueCuentan } from '@/lib/tope-de-materias-server'
import { puedeCrearOtraMateria } from '@/lib/tope-de-materias'

export const dynamic = 'force-dynamic'

/**
 * Me preparo solo. CH7b (patrón de AQ1): para quien tiene cuenta, la lista de materias y su
 * avance se leen acá, en el servidor, con las mismas funciones que `/api/autodidacta` y
 * `/api/student/materias-progreso`, y la pantalla llega dibujada. Antes mostraba «Armando tu
 * espacio» hasta que el navegador bajaba el JavaScript y hacía los dos pedidos. El invitado no
 * pasa por acá; si una lectura falla, la pantalla cae al camino de siempre (pedirla desde el navegador).
 *
 * L58 (C687): la pestaña «Practicar» llega con `?practicar=1`; con una sola materia va directo a ella. Se decide acá, con la lista
 * recién leída (sin consultas de más, y sin quedar apuntando a una materia archivada).
 */
export default async function AutodidactaPage(props: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const practicar = (await props?.searchParams)?.practicar === '1'
  let unica: number | null = null
  let inicial: AutodidactaInicial | undefined
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest) {
      const [estado, resumen, repaso, cuentan] = await Promise.all([
        leerAutodidacta(viewer.id),
        // El resumen es opcional: si falla, solo él se pide desde el navegador.
        leerResumenDeMaterias(viewer.id, { detalle: false, cupo: true }).catch((error) => {
          captureRouteFailure(error, { endpoint: '/autodidacta', operation: 'lectura-inicial-resumen' })
          return null
        }),
        // CI5: el repaso también es opcional; el docente en vista previa no lo ve, así que no se lee. Si falla, la tarjeta lo pide sola.
        viewer.role === 'DOCENTE'
          ? null
          : paraRepasarHoy(viewer.id).catch((error) => {
              captureRouteFailure(error, { endpoint: '/autodidacta', operation: 'lectura-inicial-repaso' })
              return null
            }),
        // CQ2: cuántas cuentan para el tope de 5. Si falla, se deja agregar: el servidor lo vuelve a validar al crear.
        materiasQueCuentan(viewer.id).catch((error) => {
          captureRouteFailure(error, { endpoint: '/autodidacta', operation: 'lectura-inicial-tope' })
          return null
        }),
      ])
      if (practicar && estado.materias.length === 1) unica = estado.materias[0].id
      inicial = {
        estado,
        resumen: Array.isArray(resumen?.materias) ? resumen.materias : undefined,
        ...(repaso ? { repaso } : {}),
        ...(cuentan !== null ? { puedeAgregar: puedeCrearOtraMateria(cuentan) } : {}),
      }
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/autodidacta', operation: 'lectura-inicial' })
  }
  // Fuera del `try`: `redirect` corta lanzando.
  if (unica !== null) redirect(`/autodidacta/${unica}`)
  return <AutodidactaCliente inicial={inicial} />
}
