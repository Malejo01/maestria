import { cookies } from 'next/headers'
import { AppGuards } from '@/components/app-guards'
import { AvisoSesionVencida } from '@/components/sistema/aviso-sesion-vencida'
import { Caparazon } from '@/components/caparazon/caparazon'
import { SincronizaContexto } from '@/components/caparazon/sincroniza-contexto'
import { COOKIE_CONTEXTO_ALUMNO, leerContexto } from '@/lib/contexto-alumno'
import { SessionProvider } from 'next-auth/react'
import { getSession, getViewer } from '@/lib/auth-session'
import { leerModalidad } from '@/lib/modalidad-server'
import { cursosDisponibles, quedaComoAlumnaPorSuCurso } from '@/lib/cursos-institucion-server'
import { captureRouteFailure } from '@/lib/observability'
import { COOKIE_DE_PERFIL, normalizarPerfil } from '@/lib/perfil-de-inicio'
import { quienEntroDe } from '@/lib/quien-entro'

/**
 * L55 (C668) · La cuenta sin rol que ya estaba sumada a un curso queda como alumna al entrar. Solo con la sesión sin rol. Va acá, antes
 * de dibujar: más abajo la bienvenida consulta el rol guardado antes de que esté escrito. La sesión vieja la pone al día ella.
 */
async function alumnaPorSuCurso(viewer: Awaited<ReturnType<typeof getViewer>>): Promise<void> {
  if (!viewer || viewer.isGuest || viewer.role) return
  try {
    if (await cursosDisponibles()) await quedaComoAlumnaPorSuCurso(viewer.id)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/(app)/layout', operation: 'rol-de-alumno' })
  }
}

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
  await alumnaPorSuCurso(viewer)
  // AG2: sólo el docente con cuenta necesita la modalidad (para llamar «Grupos» o «Alumnos» a su destino).
  const modalidad = viewer && !viewer.isGuest && viewer.role === 'DOCENTE' ? await leerModalidad(viewer.id) : null

  // AN1: la preferencia de vista del inicio viaja en una cookie con sólo el nombre del perfil.
  const jar = await cookies()
  const inicio = normalizarPerfil(jar.get(COOKIE_DE_PERFIL)?.value)
  // BJ3: «Mis tareas» o «Mis materias» en la barra del alumno, de una cookie (0 consultas por navegación).
  // Sin la cookie (o de otra cuenta) la barra queda como siempre y el navegador la pide una vez.
  const esAlumnoConCuenta = !!viewer && !viewer.isGuest && viewer.role === 'ALUMNO'
  const contextoAlumno = esAlumnoConCuenta ? leerContexto(jar.get(COOKIE_CONTEXTO_ALUMNO)?.value, viewer.id) : null

  return (
    <SessionProvider session={session}>
      <AppGuards>
        {esAlumnoConCuenta && !contextoAlumno && <SincronizaContexto userId={viewer.id} />}
        <Caparazon quien={quienEntroDe(viewer, modalidad, inicio, contextoAlumno)}>
          {/* BJ5: «Tu sesión venció», cuando una API responde 401 sesion_vencida. */}
          <AvisoSesionVencida esInvitado={!!viewer?.isGuest} esAlumno={viewer?.role === 'ALUMNO'} />
          {children}
        </Caparazon>
      </AppGuards>
    </SessionProvider>
  )
}
