import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Una marca chica que acompaña a un texto («Propio», «Currículum»). Nunca va
 * sola: lleva su palabra escrita, el color no es lo que dice.
 *
 *  - neutro: borde y `texto-suave`.
 *  - accion: `accion-tenue`, para lo que viene de una fuente oficial.
 */
type Tono = 'neutro' | 'accion'

const TONOS: Record<Tono, string> = {
  neutro: 'border border-borde bg-superficie-tarjeta text-texto-suave',
  accion: 'border border-accion-tenue-borde bg-accion-tenue text-texto',
}

export function Insignia({
  tono = 'neutro',
  titulo,
  className,
  children,
}: {
  tono?: Tono
  /** Sale al pasar el mouse. */
  titulo?: string
  className?: string
  children: ReactNode
}) {
  return (
    <span
      title={titulo}
      className={cn('etiqueta inline-flex shrink-0 items-center rounded-sm px-2 py-1', TONOS[tono], className)}
    >
      {children}
    </span>
  )
}
