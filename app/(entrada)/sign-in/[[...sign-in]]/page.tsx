import { emailDisponible } from '@/lib/ingreso-email'
import { PixelDeMeta } from '@/components/publico/pixel-de-meta'
import { IngresoCliente } from './ingreso-cliente'

// Se decide en cada pedido, no al construir: la opción de email depende de las
// variables del servidor (AUTH_RESEND_KEY / AUTH_EMAIL_FROM).
export const dynamic = 'force-dynamic'

export default function SignInPage() {
  return (
    <>
      <PixelDeMeta pixelId={process.env.META_PIXEL_ID} />
      <IngresoCliente conEmail={emailDisponible()} />
    </>
  )
}
