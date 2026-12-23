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
    <span className={cn('inline-flex min-w-0 max-w-full flex-col items-start', abierto && 'w-full basis-full', className)}>
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={idPanel}
        aria-label={T.boton(estado)}
        onClick={() => setAbierto((v) => !v)}
        className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-md border border-borde-control px-2 hover:border-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
      >
        {children}
        <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 text-texto transition-transform', abierto && 'rotate-180')} />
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
            className="nota mt-1 flex w-full min-w-0 flex-col gap-0.5 overflow-hidden break-words rounded-md border border-borde bg-superficie-base px-3 py-2 text-texto"
          >
            <span className="font-semibold">{T.resumen(origen.tareas, origen.practicas)}</span>
            <span className="text-texto-suave">
              {fechas.tipo === 'ninguna' && T.sinFechas}
              {fechas.tipo === 'lista' && T.fechas(fechas.fechas)}
              {fechas.tipo === 'rango' && T.rango(fechas.primera, fechas.ultima)}
            </span>
            <details className="text-texto-suave">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accion">{T.comoSeCuenta}</summary>
              <span className="block">{T.nota}</span>
            </details>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}
