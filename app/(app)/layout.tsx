import { cookies } from 'next/headers'
import { AppGuards } from '@/components/app-guards'
import { AvisoSesionVencida } from '@/components/sistema/aviso-sesion-vencida'
import { Caparazon } from '@/components/caparazon/caparazon'
import { SincronizaContexto } from '@/components/caparazon/sincroniza-contexto'
import { COOKIE_CONTEXTO_ALUMNO, leerContexto } from '@/lib/contexto-alumno'
import { SessionProvider } from 'next-auth/react'
import { getSession, getViewer } from '@/lib/auth-session'
import { ingresoEnAppDelPedido } from '@/lib/app-de-meta-server'
import { IngresoEnAppProvider } from '@/components/entrada/ingreso-en-app'
import { leerModalidad } from '@/lib/modalidad-server'
import { COOKIE_DE_PERFIL, normalizarPerfil } from '@/lib/perfil-de-inicio'
import { quienEntroDe } from '@/lib/quien-entro'

/**
 * Marco de las pantallas de la app (todo lo que no es entrada ni cuestionario a
 * pantalla completa). Resuelve en el servidor quién está mirando —cuenta o
 * invitado, por la misma vía que las rutas: getViewer()— para que la barra
 * correcta salga en el primer pintado y no después de un fetch. También si es
 * de la lista de admin, que es una variable de entorno que el navegador no ve.
 */
export default async function AppShellLayout({ children }: { children: React.ReactNode }) {
  // AM8: la sesión baja con la página. Sin esto, el navegador pedía /api/auth/session
  // y hasta que llegaba la respuesta el caparazón no dibujaba nada (status === 'loading').
  // Con la sesión inicial el estado es «autenticado» o «sin sesión» desde el primer render,
  // también en el HTML del servidor. Las dos lecturas salen del mismo JWT y corren juntas.
  const [session, viewer] = await Promise.all([getSession(), getViewer()])
  // AG2: sólo el docente con cuenta necesita la modalidad (para llamar «Grupos» o «Alumnos» a su destino).
  const modalidad = viewer && !viewer.isGuest && viewer.role === 'DOCENTE' ? await leerModalidad(viewer.id) : null

  // AN1: la preferencia de vista del inicio viaja en una cookie con sólo el nombre del perfil.
  const jar = await cookies()
  const inicio = normalizarPerfil(jar.get(COOKIE_DE_PERFIL)?.value)
  // BJ3: «Mis tareas» o «Mis materias» en la barra del alumno, de una cookie (0 consultas por navegación).
  // Sin la cookie (o de otra cuenta) la barra queda como siempre y el navegador la pide una vez.
  const esAlumnoConCuenta = !!viewer && !viewer.isGuest && viewer.role === 'ALUMNO'
  const contextoAlumno = esAlumnoConCuenta ? leerContexto(jar.get(COOKIE_CONTEXTO_ALUMNO)?.value, viewer.id) : null

  // L60-7c: adentro de Instagram o Facebook, los botones de Google de adentro de la app cambian.
  const ingresoEnApp = await ingresoEnAppDelPedido()

  return (
    <SessionProvider session={session}>
      <IngresoEnAppProvider valor={ingresoEnApp}>
      <AppGuards>
        {esAlumnoConCuenta && !contextoAlumno && <SincronizaContexto userId={viewer.id} />}
        <Caparazon quien={quienEntroDe(viewer, modalidad, inicio, contextoAlumno)}>
          {/* BJ5: «Tu sesión venció», cuando una API responde 401 sesion_vencida. */}
          <AvisoSesionVencida esInvitado={!!viewer?.isGuest} esAlumno={viewer?.role === 'ALUMNO'} />
          {children}
        </Caparazon>
      </AppGuards>
      </IngresoEnAppProvider>
    </SessionProvider>
  )
}
