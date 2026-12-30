import { headers } from 'next/headers'
import { emailDisponible } from '@/lib/ingreso-email'
import { enAppDeMeta } from '@/lib/app-de-meta'
import { PixelDeMeta } from '@/components/publico/pixel-de-meta'
import { pixelParaPagina } from '@/lib/pixel-visitante'
import { IngresoCliente } from './ingreso-cliente'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.ingresar }

// Se decide en cada pedido, no al construir: la opción de email depende de las
// variables del servidor (AUTH_RESEND_KEY / AUTH_EMAIL_FROM).
export const dynamic = 'force-dynamic'

export default async function SignInPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  // BU1 (C16): solo con el origen del embudo de docentes; ver lib/pixel-guardia.ts.
  const pixelId = await pixelParaPagina('sign-in', await searchParams)
  // L60-7: adentro de Instagram o Facebook Google no abre; se decide acá para que la pantalla ya llegue ordenada.
  const enApp = enAppDeMeta((await headers()).get('user-agent'))
  return (
    <>
      <PixelDeMeta pixelId={pixelId} />
      <IngresoCliente conEmail={emailDisponible()} enApp={enApp} />
    </>
  )
}
