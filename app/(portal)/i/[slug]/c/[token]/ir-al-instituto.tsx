'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import type { ReactNode, ComponentProps } from 'react'

/**
 * DD3 (C245) · Destino de «Ir al inicio» desde el link de curso que no sirve: el portal del mismo instituto (`/i/<slug>`).
 * Relativo y con el slug codificado, así que no puede salir del sitio ni empezar con `//`. Sin slug, la portada (`/`).
 */
export function destinoDelInstituto(slug: unknown): string {
  const valor = Array.isArray(slug) ? slug[0] : slug
  if (typeof valor !== 'string' || valor.trim() === '') return '/'
  return `/i/${encodeURIComponent(valor)}`
}

/** DD6 · Reenvía el resto de las props: `<Boton asChild>` le pasa sus clases (y lo que haga falta) por el Slot de Radix. */
export function IrAlInstituto({ children, ...props }: { children: ReactNode } & Omit<ComponentProps<'a'>, 'href' | 'children'>) {
  const params = useParams<{ slug?: string | string[] }>()
  return (
    <Link href={destinoDelInstituto(params?.slug)} {...props}>
      {children}
    </Link>
  )
}
