import { AppGuards } from '@/components/app-guards'
import { Caparazon } from '@/components/caparazon/caparazon'
import { SessionProvider } from 'next-auth/react'
import { getSession, getViewer } from '@/lib/auth-session'
import { leerModalidad } from '@/lib/modalidad-server'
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

  return (
    <SessionProvider session={session}>
      <AppGuards>
        <Caparazon quien={quienEntroDe(viewer, modalidad)}>{children}</Caparazon>
      </AppGuards>
    </SessionProvider>
  )
}
