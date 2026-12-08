import { emailDisponible } from '@/lib/ingreso-email'
import { PixelDeMeta } from '@/components/publico/pixel-de-meta'
import { pixelParaVisitante } from '@/lib/pixel-visitante'
import { IngresoCliente } from './ingreso-cliente'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.ingresar }

// Se decide en cada pedido, no al construir: la opción de email depende de las
// variables del servidor (AUTH_RESEND_KEY / AUTH_EMAIL_FROM).
export const dynamic = 'force-dynamic'

export default async function SignInPage() {
  const pixelId = await pixelParaVisitante()
  return (
    <>
      <PixelDeMeta pixelId={pixelId} />
      <IngresoCliente conEmail={emailDisponible()} />
    </>
  )
}
