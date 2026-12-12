import { SessionProvider } from 'next-auth/react'
import { AppGuards } from '@/components/app-guards'
import { FocoAlNavegar } from '@/components/caparazon/foco-al-navegar'
import { getSession } from '@/lib/auth-session'

export default async function FocusLayout({ children }: { children: React.ReactNode }) {
  // AM8: la sesión baja con la página (ver app/(app)/layout.tsx).
  const session = await getSession()
  return (
    <SessionProvider session={session}>
      <AppGuards>
        <FocoAlNavegar />
        {/* LS406 · `id` y `tabIndex`: adonde va el foco si se pierde al cambiar de pantalla. */}
        <div id="contenido" tabIndex={-1} className="min-h-screen outline-none">{children}</div>
      </AppGuards>
    </SessionProvider>
  )
}
