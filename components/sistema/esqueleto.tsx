'use client'

import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

/**
 * Un bloque gris del tamaño de lo que va a venir. Es decorativo: quien lee con
 * lector de pantalla recibe el texto de `ZonaDeCarga`, no una lista de cajas.
 */
export function Esqueleto({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('block rounded-[var(--radio-sm)] bg-borde', className)} />
}

const LATIDO = { opacity: [1, 0.55, 1] }
const TRANSICION_DEL_LATIDO = { duration: 1.6, ease: 'easeInOut' as const, repeat: Infinity }

/** L47 · El latido solo para bloques grises, cuando en la zona hay texto que se lee (la opacidad le bajaba el contraste). */
export function Latido({ children, className }: { children: ReactNode; className?: string }) {
  const sinMovimiento = useReducedMotion()
  return (
    <motion.div className={className} animate={sinMovimiento ? undefined : LATIDO} transition={TRANSICION_DEL_LATIDO}>
      {children}
    </motion.div>
  )
}

/**
 * Envuelve los bloques de una pantalla que todavía está leyendo sus datos.
 *
 * Existe porque "todavía no sé" no se puede dibujar como una pantalla vacía:
 * cinco segundos en blanco se leen como que la app está rota. El esqueleto
 * tiene la forma de lo que viene, así que cuando llegan los datos nada salta.
 *
 * El latido es de Framer Motion, como toda animación del sistema, y es UNO por
 * zona (no uno por bloque). Con `prefers-reduced-motion` queda quieto: sigue
 * diciendo "acá va a haber algo" sin moverse. `role="status"` lo anuncia.
 */
export function ZonaDeCarga({
  etiqueta,
  children,
  className,
  sinLatido = false,
}: {
  /** L47: hay texto visible adentro; el latido va con `Latido` solo sobre los bloques. */
  sinLatido?: boolean
  /** Qué se está cargando, para quien no ve los bloques. */
  etiqueta: string
  children: ReactNode
  className?: string
}) {
  const sinMovimiento = useReducedMotion()

  return (
    <motion.div
      role="status"
      aria-busy="true"
      className={className}
      animate={sinMovimiento || sinLatido ? undefined : LATIDO}
      transition={TRANSICION_DEL_LATIDO}
    >
      <span className="sr-only">{etiqueta}</span>
      {children}
    </motion.div>
  )
}

/**
 * LS368 · El esqueleto de una pantalla cualquiera: un título y tarjetas de alto fijo. Es lo que ponen los `loading.tsx` de las
 * rutas pesadas, cada uno con su propia etiqueta («Cargando el grupo…»).
 */
export function EsqueletoDePantalla({ etiqueta, tarjetas = 3 }: { etiqueta: string; tarjetas?: number }) {
  return (
    <ZonaDeCarga etiqueta={etiqueta} className="flex flex-col gap-3">
      <Esqueleto className="h-8 w-48 max-w-full" />
      {Array.from({ length: tarjetas }, (_, fila) => (
        <div key={fila} className="flex min-h-[5.5rem] flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <Esqueleto className="h-4 w-40 max-w-full" />
          <Esqueleto className="h-3 w-24 max-w-full" />
        </div>
      ))}
    </ZonaDeCarga>
  )
}
