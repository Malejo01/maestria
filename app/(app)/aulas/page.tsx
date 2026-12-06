import { MisAulas, type AulasIniciales } from '@/components/alumno/mis-aulas'
import { getViewer } from '@/lib/auth-session'
import { aulasDelAlumno } from '@/lib/aulas-del-alumno-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * Mis tareas (el inicio del alumno). AM8: la lista de grupos y tareas se lee
 * acá, en el servidor, y la pantalla llega dibujada. Antes llegaba «Buscando
 * tus tareas…» y recién después de bajar el JavaScript y pedir
 * `/api/student/classrooms` aparecían las tareas. Si la lectura falla, la
 * pantalla cae al camino de siempre (pedirla desde el navegador).
 */
export default async function MisAulasPage() {
  let inicial: AulasIniciales | undefined
  try {
    const viewer = await getViewer()
    if (viewer) inicial = await aulasDelAlumno(viewer)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/aulas', operation: 'lectura-inicial' })
  }
  return <MisAulas inicial={inicial} />
}
