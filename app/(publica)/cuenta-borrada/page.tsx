import type { Metadata } from 'next'
import Link from 'next/link'
import { BAJA_DE_CUENTA } from '@/lib/textos'

const T = BAJA_DE_CUENTA.borrada

export const metadata: Metadata = { title: T.titulo, robots: { index: false } }

/** EQE2.2 (G3) · Adónde se llega después de borrar la cuenta, ya sin sesión. */
export default function CuentaBorradaPage() {
  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-4 py-10">
      <h1 className="titulo-l text-texto">{T.titulo}</h1>
      <p className="cuerpo text-texto">{T.detalle}</p>
      <Link href="/" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2">
        {T.inicio}
      </Link>
    </div>
  )
}
