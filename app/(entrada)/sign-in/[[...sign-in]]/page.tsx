import { emailDisponible } from '@/lib/ingreso-email'
import { IngresoCliente } from './ingreso-cliente'

// Se decide en cada pedido, no al construir: la opción de email depende de las
// variables del servidor (AUTH_RESEND_KEY / AUTH_EMAIL_FROM).
export const dynamic = 'force-dynamic'

export default function SignInPage() {
  return <IngresoCliente conEmail={emailDisponible()} />
}
