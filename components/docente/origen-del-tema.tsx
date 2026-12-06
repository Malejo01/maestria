'use client'

import { useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { fechasDelOrigen, type OrigenDelTema } from '@/lib/origen-del-tema'
import { ORIGEN_DEL_TEMA as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * AO3 · Botón con el estado del tema que, al tocarlo, abre una fila con de
 * dónde sale: «3 tareas, 12 prácticas» y las fechas. Se maneja con teclado
 * (es un <button> con aria-expanded). `estado` es la palabra del estado
 * («Dominado», «Flojo»); `children` es el chip ya dibujado.
 * Sin origen (la lectura no lo trajo) se dibuja sólo el chip.
 */
export function OrigenDelTema({
  origen,
  estado,
  children,
  className,
}: {
  origen: OrigenDelTema | null | undefined
  estado: string
  children: React.ReactNode
  className?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const idPanel = useId()
  const sinMovimiento = useReducedMotion()
  if (!origen) return <>{children}</>
  const fechas = fechasDelOrigen(origen)

  return (
    <span className={cn('inline-flex min-w-0 flex-col items-start', className)}>
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={idPanel}
        aria-label={T.boton(estado)}
        onClick={() => setAbierto((v) => !v)}
        className="inline-flex max-w-full items-center gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
      >
        {children}
        <ChevronDown aria-hidden="true" className={cn('size-3.5 shrink-0 text-texto-suave transition-transform', abierto && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.span
            id={idPanel}
            key="panel"
            role="group"
            aria-label={T.titulo}
            initial={sinMovimiento ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={sinMovimiento ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={sinMovimiento ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
            className="nota mt-1 flex flex-col gap-0.5 overflow-hidden rounded-md border border-borde bg-superficie-base px-3 py-2 text-texto"
          >
            <span className="font-semibold">{T.resumen(origen.tareas, origen.practicas)}</span>
            <span className="text-texto-suave">
              {fechas.tipo === 'ninguna' && T.sinFechas}
              {fechas.tipo === 'lista' && T.fechas(fechas.fechas)}
              {fechas.tipo === 'rango' && T.rango(fechas.primera, fechas.ultima)}
            </span>
            <span className="text-texto-suave">{T.nota}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}
