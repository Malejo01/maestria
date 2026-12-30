import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { PrimeraVez } from '@/components/alumno/primera-vez'
import { MisAulas, type AulasIniciales } from '@/components/alumno/mis-aulas'
import { VistaDelCurso } from '@/components/docente/vista-del-curso'
import { getTeacherViewer, getViewer } from '@/lib/auth-session'
import { aulasDelAlumno } from '@/lib/aulas-del-alumno-server'
import { tieneMateriasPersonales } from '@/lib/autodidacta-server'
import { aulasLlevaAMisMaterias, COOKIE_SALIDA_VISTA } from '@/lib/contexto-alumno'
import { resolverCaparazon } from '@/lib/navegacion'
import { destinoDelInvitado } from '@/lib/portal-materia-server'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { esIdDeLaBase } from '@/lib/id-valido'
import { canStartAssignment } from '@/lib/classrooms'
import { captureRouteFailure } from '@/lib/observability'
import { TITULOS as TIT } from '@/lib/textos'
import { vistaDelCurso } from '@/lib/vista-del-curso-server'

export const metadata = { title: TIT.tareas }

export const dynamic = 'force-dynamic'

/**
 * Mis tareas (el inicio del alumno). AM8: la lista de grupos y tareas se lee
 * acá, en el servidor, y la pantalla llega dibujada. Antes llegaba «Buscando
 * tus tareas…» y recién después de bajar el JavaScript y pedir
 * `/api/student/classrooms` aparecían las tareas. Si la lectura falla, la
 * pantalla cae al camino de siempre (pedirla desde el navegador).
 */
export default async function MisAulasPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  let inicial: AulasIniciales | undefined
  let primeraVezDe: string | null = null
  let esInvitado = false
  // EQD8.2 · La docente mirando la app como la ve un alumno: su rol no cambia (lib/navegacion.ts).
  let vistaPrevia = false
  let sinGrupo = false
  let volverAlInstituto: string | null = null
  const parametros = await searchParams
  const codigoDeLaUrl = parametros?.codigo
  // EQE6.3 · «Ver como alumno» con un curso propio (`?curso=12`, o el último).
  const cursoPedido = Number(parametros?.curso)
  let delCurso: Awaited<ReturnType<typeof vistaDelCurso>> = null
  try {
    const viewer = await getViewer()
    if (viewer) inicial = await aulasDelAlumno(viewer)
    // BY1: un invitado del portal, sin grupos y sin ?codigo, vuelve a su instituto (no a «Todavía no estás en ningún grupo»).
    if (viewer?.isGuest && inicial && inicial.classrooms.length === 0 && !inicial.traspasoPendiente && !codigoDeLaUrl) {
      try {
        const destino = await destinoDelInvitado(viewer.id)
        if (destino !== '/aulas') volverAlInstituto = destino
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/aulas', operation: 'volver-al-instituto' }) // sin saberlo, se queda en /aulas
      }
    }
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
    if (viewer) {
      const docente = Boolean(await getTeacherViewer())
      vistaPrevia = resolverCaparazon({ rol: docente ? 'DOCENTE' : 'ALUMNO', esInvitado: viewer.isGuest }, '/aulas').vistaPrevia
      if (vistaPrevia && !codigoDeLaUrl && (parametros?.curso || !inicial?.classrooms.length)) {
        const id = esIdDeLaBase(cursoPedido) ? cursoPedido : null
        // Uno que no es suyo (o ya cerrado) cae en el último de los suyos.
        delCurso = (await vistaDelCurso(viewer.id, id)) ?? (id === null ? null : await vistaDelCurso(viewer.id, null))
      }
      if (!docente) {
        primeraVezDe = viewer.id
        esInvitado = viewer.isGuest
      }
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/aulas', operation: 'lectura-inicial' })
  }
  if (delCurso) return <VistaDelCurso key={delCurso.curso.id} {...delCurso} />
  if (volverAlInstituto) redirect(volverAlInstituto)
  // BK7: sin grupo y con materias para el examen, «Mis tareas» no tiene nada que mostrar: se va a «Mis materias».
  // Con ?codigo (el enlace «Tengo un código de mi profe») se queda: ahí se escribe el código.
  // EQC15.3: si salió de un grupo y todavía no vio el aviso, se queda a leerlo.
  const salidaSinVer = Boolean(inicial?.salio || inicial?.sacada) && (await cookies()).get(COOKIE_SALIDA_VISTA)?.value !== primeraVezDe
  // LS69: con un traspaso pendiente todavía no se sabe si tiene grupos: no se la manda a «Mis materias» antes de saberlo.
  if (!inicial?.traspasoPendiente && aulasLlevaAMisMaterias({ cuenta: primeraVezDe !== null && !esInvitado, cantidadDeGrupos: inicial?.classrooms.length ?? 0, tieneMaterias: sinGrupo, codigo: codigoDeLaUrl, salidaSinVer })) {
    redirect('/autodidacta')
  }
  return (
    <>
      <MisAulas inicial={inicial} vistaPrevia={vistaPrevia} />
      {primeraVezDe && <PrimeraVez usuarioId={primeraVezDe} invitado={esInvitado} sinGrupo={sinGrupo} conTarea={Boolean(inicial?.classrooms.some((c) => c.assignments.some((a) => canStartAssignment(a.state))))} />}
    </>
  )
}
