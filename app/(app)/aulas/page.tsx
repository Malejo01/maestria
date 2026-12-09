import { PrimeraVez } from '@/components/alumno/primera-vez'
import { MisAulas, type AulasIniciales } from '@/components/alumno/mis-aulas'
import { getTeacherViewer, getViewer } from '@/lib/auth-session'
import { aulasDelAlumno } from '@/lib/aulas-del-alumno-server'
import { captureRouteFailure } from '@/lib/observability'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.tareas }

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
  let primeraVezDe: string | null = null
  let esInvitado = false
  try {
    const viewer = await getViewer()
    if (viewer) inicial = await aulasDelAlumno(viewer)
    // AZ1: un docente en vista previa de alumno no ve la guía; su rol no cambia.
    // El rol sale de la base (no del JWT, que lo guarda en caché).
    if (viewer && !(await getTeacherViewer())) {
      primeraVezDe = viewer.id
      esInvitado = viewer.isGuest
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/aulas', operation: 'lectura-inicial' })
  }
  return (
    <>
      <MisAulas inicial={inicial} />
      {primeraVezDe && <PrimeraVez usuarioId={primeraVezDe} invitado={esInvitado} />}
    </>
  )
}
