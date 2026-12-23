'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { guardarConsentimientoEnNavegador } from '@/lib/consentimiento-cookies'
import { useConsentimiento } from '@/lib/consentimiento-hook'
import { COOKIES as T } from '@/lib/textos'

/**
 * L6 · A 390 px el aviso es más bajo (`p-3`, menos aire entre texto y botones, y los dos botones siempre en una fila); el texto y la elección no cambian.
 * AW3 · Barra discreta abajo con Aceptar / Rechazar (las dos con el mismo peso visual). Guarda la elección y no
 * vuelve a aparecer. Solo se monta desde el píxel, y éste solo existe si
 * `META_PIXEL_ID` está cargado: sin píxel no hay nada que consentir.
 */
export function AvisoDeCookies() {
  const visible = useConsentimiento() === 'sin_elegir'
  const reducir = useReducedMotion()

  const ref = useRef<HTMLElement>(null)

  // En celular el aviso es alto: mientras está a la vista, la página gana ese
  // mismo espacio abajo para que no tape el pie.
  useEffect(() => {
    if (!visible) return
    const cuerpo = document.body
    const anterior = cuerpo.style.paddingBottom
    const ajustar = () => {
      cuerpo.style.paddingBottom = `${ref.current?.offsetHeight ?? 0}px`
    }
    ajustar()
    window.addEventListener('resize', ajustar)
    return () => {
      window.removeEventListener('resize', ajustar)
      cuerpo.style.paddingBottom = anterior
    }
  }, [visible])

  const elegir = (valor: 'si' | 'no') => {
    guardarConsentimientoEnNavegador(valor)
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.section
          ref={ref}
          aria-label={T.etiqueta}
          data-aviso-de-cookies
          className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 sm:p-3 print:hidden"
          initial={reducir ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducir ? { opacity: 0 } : { opacity: 0, y: 16 }}
          transition={{ duration: reducir ? 0 : 0.2 }}
        >
          <div className="flex w-full max-w-2xl flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
            <p className="cuerpo-s flex-1 text-texto">
              {T.texto}{' '}
              <Link href="/privacidad" prefetch={false} className="font-semibold text-texto underline underline-offset-2">
                {T.masInfo}
              </Link>
            </p>
            <div className="flex flex-row gap-2">
              <Boton variante="secundario" onClick={() => elegir('no')} className="flex-1 sm:flex-none">
                {T.rechazar}
              </Boton>
              <Boton variante="secundario" onClick={() => elegir('si')} className="flex-1 sm:flex-none">
                {T.aceptar}
              </Boton>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
