import { SessionProvider } from 'next-auth/react'
import { AppGuards } from '@/components/app-guards'
import { Caparazon } from '@/components/caparazon/caparazon'
import { getSession, getViewer } from '@/lib/auth-session'
import { leerModalidad } from '@/lib/modalidad-server'
import { quienEntroDe } from '@/lib/quien-entro'
import EntradaLayout from '@/app/(entrada)/layout'

/**
 * AG2: las pantallas públicas que también necesita quien ya entró (/ayuda,
 * /novedades, /precios). Sin sesión, el marco de la entrada de siempre. Con
 * sesión (cuenta o invitado), el caparazón de su contexto: la misma barra y el
 * mismo menú que en el resto de la app, para que un docente que abre la ayuda
 * o los precios no pierda la barra ni el avatar.
 */
export default async function PublicaLayout({ children }: { children: React.ReactNode }) {
  // LS41: la sesión baja con la página (como en app/(app)): el navegador no la vuelve a pedir.
  const [viewer, session] = await Promise.all([getViewer(), getSession()])
  if (!viewer) return <EntradaLayout>{children}</EntradaLayout>
  // Igual que app/(app): el docente con cuenta necesita su modalidad para que el destino se llame «Grupos» o «Alumnos».
  const modalidad = !viewer.isGuest && viewer.role === 'DOCENTE' ? await leerModalidad(viewer.id) : null

  return (
    <SessionProvider session={session}>
      <AppGuards>
        {/* data-con-barra: las pantallas ocultan su logo de cabecera, que ya está en la barra. */}
        <Caparazon quien={quienEntroDe(viewer, modalidad)}>
          <div data-con-barra="">{children}</div>
        </Caparazon>
      </AppGuards>
    </SessionProvider>
  )
}
