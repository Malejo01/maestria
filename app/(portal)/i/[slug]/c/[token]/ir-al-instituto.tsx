'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import type { ReactNode } from 'react'

/**
 * DD3 (C245) · Destino de «Ir al inicio» desde el link de curso que no sirve: el portal del mismo instituto (`/i/<slug>`).
 * Relativo y con el slug codificado, así que no puede salir del sitio ni empezar con `//`. Sin slug, la portada (`/`).
 */
export function destinoDelInstituto(slug: unknown): string {
  const valor = Array.isArray(slug) ? slug[0] : slug
  if (typeof valor !== 'string' || valor.trim() === '') return '/'
  return `/i/${encodeURIComponent(valor)}`
}

export function IrAlInstituto({ children }: { children: ReactNode }) {
  const params = useParams<{ slug?: string | string[] }>()
  return <Link href={destinoDelInstituto(params?.slug)}>{children}</Link>
}
