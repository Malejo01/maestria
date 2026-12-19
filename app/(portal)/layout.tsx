import { SessionProvider } from 'next-auth/react'
import { MarcoDeEntrada } from '@/components/entrada/marco-de-entrada'
import { getSession } from '@/lib/auth-session'

/**
 * BV3 · La portada de un instituto (`/i/<slug>`): el marco de las pantallas de entrada (sin barra) con la sesión que baja del
 * servidor, como `(aula)`, para que «Ya tengo cuenta» y el que ya entró no vean primero el formulario. Un solo proveedor: acá.
 */
export const dynamic = 'force-dynamic'

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  return (
    <SessionProvider session={session}>
      <MarcoDeEntrada>{children}</MarcoDeEntrada>
    </SessionProvider>
  )
}
