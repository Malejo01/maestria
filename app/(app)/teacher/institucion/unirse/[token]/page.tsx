import { notFound } from 'next/navigation'
import { AceptarInvitacion } from '@/components/institucion/aceptar-invitacion'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { getViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { coordinacionYaAsignada } from '@/lib/invitacion-de-coordinacion-server'
import { CoordinacionOcupada } from '@/components/institucion/coordinacion-ocupada'
import { InvitacionConCuentaDeAlumno } from '@/components/institucion/invitacion-con-cuenta-de-alumno'
import { institucionDeLaInvitacion, miInstitucion, puedeSumarseComoDocente, rolDeLaCuenta } from '@/lib/instituciones-server'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { YaSosDocente } from '@/components/institucion/ya-sos-docente'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION as T, NO_ENCONTRADA, TITULOS as TIT } from '@/lib/textos'

export const dynamic = 'force-dynamic'

// El token viaja en la URL: que no salga en el encabezado Referer si la página enlaza afuera.
export const metadata = { title: TIT.unirseAUnaInstitucion, robots: { index: false, follow: false }, referrer: 'no-referrer' as const }

/**
 * BC2 · La invitación por link. Sin MAESTRIA_INSTITUCIONES=1, 404. Para ver a qué institución
 * te invitan hay que tener sesión de cuenta, como docente o sin rol todavía (el proxy manda al ingreso al resto). El token no
 * se confirma ni se niega a quien no lo tiene: un link malo muestra «ya no sirve».
 */
export default async function UnirseAInstitucionPage({ params }: { params: Promise<{ token: string }> }) {
  if (!institucionesActivas()) notFound()
  // CW2 · Cuenta (no invitado) con rol DOCENTE o sin rol: la docente nueva llega acá antes de la bienvenida. Una de alumno, 404.
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) notFound()
  let puede = false
  let esAlumno = false
  try {
    puede = await puedeSumarseComoDocente(viewer.id)
    // CX2 · Una cuenta de alumno ve qué pasa y cómo seguir (el proxy la deja pasar solo con GET a esta ruta).
    if (!puede) esAlumno = (await rolDeLaCuenta(viewer.id)) === 'ALUMNO'
  } catch (error) {
    // Si la base falla, 404 (no un 500 que dé pistas), pero queda registrado.
    captureRouteFailure(error, { endpoint: '/teacher/institucion/unirse/[token]', operation: 'GET' })
  }
  if (!puede && !esAlumno) notFound()
  const { token } = await params
  // C255 · Si la base tropieza acá, el link se dibuja como «ya no sirve» (no un 500), y queda registrado.
  let invitacion: Awaited<ReturnType<typeof institucionDeLaInvitacion>> = null
  let conLaBase = true
  try {
    invitacion = await institucionDeLaInvitacion(token)
  } catch (error) {
    conLaBase = false
    captureRouteFailure(error, { endpoint: '/teacher/institucion/unirse/[token]', operation: 'invitacion' })
  }

  // L57 (C681) · Un link de coordinación que ya no puede usarse se explica acá, antes de ofrecer nada.
  const ocupada = conLaBase && (await coordinacionYaAsignada(token))

  // L46 (C582) · Quien ya es docente del instituto y vuelve a su invitación usada no lee «ya no sirve».
  let yaDocenteDe: { nombre: string; conCursos: boolean; coordinacion: boolean } | null = null
  if (!invitacion && !esAlumno) {
    try {
      const mia = await miInstitucion(viewer.id)
      if (mia?.rol === 'docente' || mia?.rol === 'coordinacion') yaDocenteDe = { nombre: mia.nombre, conCursos: await cursosDisponibles().catch(() => false), coordinacion: mia.rol === 'coordinacion' }
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/teacher/institucion/unirse/[token]', operation: 'membresia' })
    }
  }


  return (
    <div className="mx-auto w-full max-w-xl space-y-6 py-8">
      {ocupada ? (
        <CoordinacionOcupada />
      ) : invitacion && esAlumno ? (
        <InvitacionConCuentaDeAlumno nombre={invitacion.nombre} />
      ) : invitacion ? (
        // CW7 · El encabezado lo dibuja AceptarInvitacion: al sumarse se reemplaza por el aviso, que pasa a ser el h1.
        <AceptarInvitacion token={token} nombre={invitacion.nombre} coordinacion={invitacion.coordinacion === true} conTotales={totalesDeLinkActivos()} />
      ) : yaDocenteDe ? (
        <YaSosDocente institucion={yaDocenteDe.nombre} conCursos={yaDocenteDe.conCursos} coordinacion={yaDocenteDe.coordinacion} />
      ) : (
        <EstadoVacio nivel="h1" titulo={T.unirse.invalida.titulo} detalle={T.unirse.invalida.detalle}
          // Una cuenta sin rol no ve la Bienvenida en esta URL (el gate la deja pasar): el link malo no puede ser un callejón sin salida.
          accion={<Boton variante="secundario" asChild><Link href="/">{NO_ENCONTRADA.irAlInicio}</Link></Boton>} />
      )}
    </div>
  )
}
