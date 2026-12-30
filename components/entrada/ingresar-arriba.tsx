'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { NAVEGACION } from '@/lib/textos'

/** L45 (C572) · La portada y las legales: quien ya tiene cuenta entra desde arriba. Sin JavaScript también está. */
const RUTAS = new Set(['/', '/privacidad', '/terminos'])

export function IngresarArriba() {
  // L60-2: la sesión se lee solo donde el enlace puede salir: en las páginas de anuncio no hay proveedor.
  return RUTAS.has(usePathname() ?? '') ? <SiNoEntro /> : null
}

function SiNoEntro() {
  const { status } = useSession()
  if (status === 'authenticated') return null
  return (
    <Link href="/sign-in" className="cuerpo-s inline-flex min-h-11 items-center px-3 font-semibold text-texto underline underline-offset-4">
      {NAVEGACION.ingresar}
    </Link>
  )
}
