'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import * as Sentry from '@sentry/nextjs'
import { Boton } from '@/components/sistema/boton'
import { Isotipo } from '@/components/sistema/logo'
import { ERROR_DE_SECCION as T } from '@/lib/textos'

/**
 * LS390 · El cuerpo de la pantalla de error de una sección (`error.tsx`). Next la dibuja DENTRO del layout de la sección:
 * la barra y el marco siguen en pie, y el error de una pantalla no tira la app entera a `global-error`.
 *
 * Sin detalles técnicos (ni `error.message` ni el digest): lo ve una persona que no puede hacer nada con eso. El error va a
 * Sentry con la sección y el digest de Next, que es lo que sirve para encontrarlo en los registros del servidor.
 */
export function PantallaDeError({
  error,
  reset,
  seccion,
  inicio,
}: {
  error: Error & { digest?: string }
  reset: () => void
  /** Cuál sección se rompió (para Sentry): `app`, `admin`, `publica`, `entrada`, `aula` o `focus`. */
  seccion: string
  /** A dónde lleva «Ir al inicio» en esta sección. */
  inicio: string
}) {
  const titulo = useRef<HTMLHeadingElement>(null)
  // LS475 · Al aparecer, el foco va al título: quien navega con teclado o lector de pantalla empieza a leer desde lo que pasó,
  // no desde el botón que apretó antes (que ya no está).
  useEffect(() => {
    titulo.current?.focus()
  }, [])

  useEffect(() => {
    Sentry.captureException(error, { tags: { seccion, origen: 'error.tsx' }, extra: { digest: error.digest } })
  }, [error, seccion])

  return (
    <div role="alert" className="flex min-h-[60dvh] items-center justify-center bg-superficie-base p-6">
      <div className="flex max-w-md flex-col items-start gap-4">
        <Isotipo size={40} decorativo />
        <h1 ref={titulo} tabIndex={-1} className="titulo-l text-texto outline-none">
          {T.titulo}
        </h1>
        <p className="cuerpo font-normal text-texto-suave">{T.detalle}</p>
        <div className="flex flex-wrap gap-3">
          <Boton onClick={reset}>{T.probarDeNuevo}</Boton>
          <Boton variante="secundario" asChild>
            <Link href={inicio}>{T.irAlInicio}</Link>
          </Boton>
        </div>
      </div>
    </div>
  )
}
