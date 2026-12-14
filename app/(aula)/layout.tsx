import { SessionProvider } from 'next-auth/react'
import { MarcoDeEntrada } from '@/components/entrada/marco-de-entrada'
import { getSession } from '@/lib/auth-session'

/**
 * LS43 · El link de un grupo (/aula/<código>), con el mismo marco que la entrada pero la sesión que baja del servidor
 * (AM8): quien ya tiene cuenta no ve primero el formulario de nombre. Un solo proveedor: acá, no el de `(entrada)`.
 */
export const dynamic = 'force-dynamic'

export default async function AulaLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  return (
    <SessionProvider session={session}>
      <MarcoDeEntrada>{children}</MarcoDeEntrada>
    </SessionProvider>
  )
}
