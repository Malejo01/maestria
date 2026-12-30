'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { guardarConsentimientoEnNavegador } from '@/lib/consentimiento-cookies'
import { useConsentimiento } from '@/lib/consentimiento-hook'
import { COOKIES as T } from '@/lib/textos'

/**
 * L6 · A 390 px el aviso es más bajo (`p-3`, menos aire entre texto y botones, y los dos botones siempre en una fila); el texto y la elección no cambian.
 * AW3 · Barra discreta abajo con Aceptar / Rechazar (las dos con el mismo peso visual). Guarda la elección y no
 * vuelve a aparecer. Solo se monta desde el píxel, y éste solo existe si
 * `META_PIXEL_ID` está cargado: sin píxel no hay nada que consentir.
 * L62: sin animación, para no bajar framer-motion en /profes (la página del anuncio) solo por esta barra.
 */
export function AvisoDeCookies() {
  const visible = useConsentimiento() === 'sin_elegir'

  const ref = useRef<HTMLElement>(null)

  // En celular el aviso es alto: mientras está a la vista, la página gana ese
  // mismo espacio abajo para que no tape el pie.
  useEffect(() => {
    if (!visible) return
    const cuerpo = document.body
    const anterior = cuerpo.style.paddingBottom
    // L70-3: y al desplazar hasta lo que recibe el foco, tampoco queda debajo de la barra.
    const raiz = document.documentElement
    const desplazamientoAnterior = raiz.style.scrollPaddingBottom
    const ajustar = () => {
      cuerpo.style.paddingBottom = `${ref.current?.offsetHeight ?? 0}px`
      raiz.style.scrollPaddingBottom = `${ref.current?.offsetHeight ?? 0}px`
    }
    ajustar()
    window.addEventListener('resize', ajustar)
    return () => {
      window.removeEventListener('resize', ajustar)
      cuerpo.style.paddingBottom = anterior
      raiz.style.scrollPaddingBottom = desplazamientoAnterior
    }
  }, [visible])

  const elegir = (valor: 'si' | 'no') => {
    guardarConsentimientoEnNavegador(valor)
  }

  if (!visible) return null

  return (
    <section
      ref={ref}
      aria-label={T.etiqueta}
      data-aviso-de-cookies
      className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 sm:p-3 print:hidden"
    >
      <div className="flex w-full max-w-2xl flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
        <p className="cuerpo-s flex-1 text-texto">
          {T.texto}{' '}
          {/* L70-3: el ::after agranda la zona de toque, como en LegalNotice. */}
          <Link href="/privacidad" prefetch={false} className="relative whitespace-nowrap font-semibold text-texto underline underline-offset-2 after:absolute after:inset-x-0 after:-inset-y-4 after:content-['']">
            {T.masInfo}
          </Link>
        </p>
        {/* `relative`: los botones quedan por encima de la zona de toque del enlace. */}
        <div className="relative flex flex-row gap-2">
          <Boton variante="secundario" onClick={() => elegir('no')} className="flex-1 sm:flex-none">
            {T.rechazar}
          </Boton>
          <Boton variante="secundario" onClick={() => elegir('si')} className="flex-1 sm:flex-none">
            {T.aceptar}
          </Boton>
        </div>
      </div>
    </section>
  )
}
