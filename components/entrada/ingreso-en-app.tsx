'use client'

import Link from 'next/link'
import { createContext, useContext, type ReactNode } from 'react'
import type { IngresoEnApp } from '@/lib/app-de-meta'
import { Boton } from '@/components/sistema/boton'
import { INGRESO } from '@/lib/textos'

const Contexto = createContext<IngresoEnApp>(null)

/**
 * L60-7c · Dentro de la app, el dato baja por contexto desde el marco: los botones de Google están muy adentro (y el resultado
 * del cuestionario es una capa de encima). Sin proveedor vale `null`: todo como afuera de Instagram.
 */
export function IngresoEnAppProvider({ valor, children }: { valor: IngresoEnApp; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}
export const useIngresoEnApp = (): IngresoEnApp => useContext(Contexto)

/** L60-7 · La línea de quien abrió la página adentro de Instagram o Facebook. */
export function GoogleNoAbre({ conEmail, className = '' }: { conEmail: boolean; className?: string }) {
  return (
    <p data-google-no-abre className={`cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-3 text-texto ${className}`}>
      {conEmail ? INGRESO.googleNoAbre : INGRESO.googleNoAbreSinEmail}
    </p>
  )
}

/** L60-7b · Ocupa el lugar del botón de Google adentro de esas apps: lleva al ingreso, con el email primero. */
export function EntrarPorEmail({ href, className, variante }: { href: string; className?: string; variante?: 'principal' | 'secundario' }) {
  return (
    <Boton asChild className={className} variante={variante}>
      <Link href={href} data-ingreso-por-email>
        {INGRESO.email.abrir}
      </Link>
    </Boton>
  )
}
