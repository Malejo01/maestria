import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BorrarCuenta } from '@/components/cuenta/borrar-cuenta'
import { getViewer } from '@/lib/auth-session'
import { BAJA_DE_CUENTA as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: T.titulo }

/** EQE2.2 (G3) · La pantalla propia para borrar la cuenta, de docente o alumno. El invitado no tiene cuenta. */
export default async function BorrarMiCuentaPage() {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) redirect('/')

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-28 pt-8 sm:px-6 md:pb-8">
      <Link href="/cuenta" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {T.volver}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.bajada}</p>
      </header>
      <BorrarCuenta userId={viewer.id} email={viewer.email} />
    </div>
  )
}
