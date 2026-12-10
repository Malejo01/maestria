import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { PrimeraVez } from '@/components/alumno/primera-vez'
import { MisAulas, type AulasIniciales } from '@/components/alumno/mis-aulas'
import { getTeacherViewer, getViewer } from '@/lib/auth-session'
import { aulasDelAlumno } from '@/lib/aulas-del-alumno-server'
import { tieneMateriasPersonales } from '@/lib/autodidacta-server'
import { aulasLlevaAMisMaterias } from '@/lib/contexto-alumno'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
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
export default async function MisAulasPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  let inicial: AulasIniciales | undefined
  let primeraVezDe: string | null = null
  let esInvitado = false
  let sinGrupo = false
  try {
    const viewer = await getViewer()
    if (viewer) inicial = await aulasDelAlumno(viewer)
    // LS69: una cuenta real con la cookie de un invitado vigente tiene un traspaso pendiente (lo hace el navegador, con
    // `POST /guest/claim`: no se escribe en un GET). Hasta que termine, la lista de acá puede no tener sus grupos.
    if (viewer && !viewer.isGuest && inicial) {
      try {
        const invitadoId = await verifyGuestToken((await cookies()).get(GUEST_COOKIE_NAME)?.value)
        if (invitadoId && invitadoId !== viewer.id) inicial = { ...inicial, traspasoPendiente: true }
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/aulas', operation: 'traspaso-pendiente' }) // sin saberlo, se muestra como siempre
      }
    }
    // LS25: solo sin ningún grupo, y solo para cuentas, se mira si tiene materias del modo examen (un EXISTS).
    if (viewer && !viewer.isGuest && inicial && inicial.classrooms.length === 0) {
      try {
        inicial = { ...inicial, tieneMaterias: await tieneMateriasPersonales(viewer.id) }
        sinGrupo = Boolean(inicial.tieneMaterias)
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/aulas', operation: 'materias-personales' })
      }
    }
    // AZ1: un docente en vista previa de alumno no ve la guía; su rol no cambia.
    // El rol sale de la base (no del JWT, que lo guarda en caché).
    if (viewer && !(await getTeacherViewer())) {
      primeraVezDe = viewer.id
      esInvitado = viewer.isGuest
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/aulas', operation: 'lectura-inicial' })
  }
  // BK7: sin grupo y con materias para el examen, «Mis tareas» no tiene nada que mostrar: se va a «Mis materias».
  // Con ?codigo (el enlace «Tengo un código de mi profe») se queda: ahí se escribe el código.
  // LS69: con un traspaso pendiente todavía no se sabe si tiene grupos: no se la manda a «Mis materias» antes de saberlo.
  if (!inicial?.traspasoPendiente && aulasLlevaAMisMaterias({ cuenta: primeraVezDe !== null && !esInvitado, cantidadDeGrupos: inicial?.classrooms.length ?? 0, tieneMaterias: sinGrupo, codigo: (await searchParams)?.codigo })) {
    redirect('/autodidacta')
  }
  return (
    <>
      <MisAulas inicial={inicial} />
      {primeraVezDe && <PrimeraVez usuarioId={primeraVezDe} invitado={esInvitado} sinGrupo={sinGrupo} />}
    </>
  )
}
