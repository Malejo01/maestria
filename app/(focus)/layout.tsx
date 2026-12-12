import { SessionProvider } from 'next-auth/react'
import { AppGuards } from '@/components/app-guards'
import { FocoAlNavegar } from '@/components/caparazon/foco-al-navegar'
import { SaltarAlContenido } from '@/components/sistema/saltar-al-contenido'
import { getSession } from '@/lib/auth-session'

export default async function FocusLayout({ children }: { children: React.ReactNode }) {
  // AM8: la sesión baja con la página (ver app/(app)/layout.tsx).
  const session = await getSession()
  return (
    <SessionProvider session={session}>
      <AppGuards>
        <SaltarAlContenido />
        <FocoAlNavegar />
        {/* LS411 · El único <main> de la sección (las hojas son <div>); `id` y `tabIndex`: adonde va el foco si se pierde al cambiar de pantalla. */}
        <main id="contenido" tabIndex={-1} className="min-h-screen outline-none">{children}</main>
      </AppGuards>
    </SessionProvider>
  )
}
