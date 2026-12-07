'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { guardarConsentimientoEnNavegador, leerConsentimientoDelNavegador } from '@/lib/consentimiento-cookies'
import { COOKIES as T } from '@/lib/textos'

/**
 * AW3 · Barra discreta abajo con Aceptar / Rechazar. Guarda la elección y no
 * vuelve a aparecer. Solo se monta desde el píxel, y éste solo existe si
 * `META_PIXEL_ID` está cargado: sin píxel no hay nada que consentir.
 */
export function AvisoDeCookies() {
  const [visible, setVisible] = useState(false)
  const reducir = useReducedMotion()

  useEffect(() => {
    setVisible(leerConsentimientoDelNavegador() === null)
  }, [])

  const elegir = (valor: 'si' | 'no') => {
    guardarConsentimientoEnNavegador(valor)
    setVisible(false)
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.section
          aria-label={T.etiqueta}
          data-aviso-de-cookies
          className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-3 print:hidden"
          initial={reducir ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducir ? { opacity: 0 } : { opacity: 0, y: 16 }}
          transition={{ duration: reducir ? 0 : 0.2 }}
        >
          <div className="flex w-full max-w-2xl flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:flex-row sm:items-center">
            <p className="cuerpo-s flex-1 text-texto">
              {T.texto}{' '}
              <Link href="/privacidad" className="font-semibold text-texto underline underline-offset-2">
                {T.masInfo}
              </Link>
            </p>
            <div className="flex gap-2">
              <Boton variante="secundario" onClick={() => elegir('no')} className="flex-1 sm:flex-none">
                {T.rechazar}
              </Boton>
              <Boton variante="principal" onClick={() => elegir('si')} className="flex-1 sm:flex-none">
                {T.aceptar}
              </Boton>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
