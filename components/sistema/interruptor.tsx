import type { InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/**
 * Interruptor del sistema (AQ4): una pista con una perilla, no una casilla.
 *
 * Por debajo es un `<input type="checkbox" role="switch">`, así que el teclado
 * (Espacio), el foco y el lector de pantalla funcionan solos. El dibujo es un
 * hermano del input (`peer`) y cambia con `peer-checked`. Sin sombra, sólo
 * tokens; la transición la apaga globals.css con prefers-reduced-motion.
 *
 * Va dentro de una `<label>` que da el área táctil y el nombre.
 */
export function Interruptor({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'>) {
  return (
    <span className={cn('relative mt-0.5 inline-flex h-6 w-11 shrink-0', className)}>
      <input type="checkbox" role="switch" className="peer absolute inset-0 z-10 m-0 size-full cursor-[inherit] appearance-none rounded-full opacity-0" {...props} />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full border border-texto-suave bg-superficie-suave transition-colors peer-checked:border-accion peer-checked:bg-accion peer-checked:forced-colors:border-[Highlight] peer-checked:forced-colors:bg-[Highlight] peer-disabled:opacity-60 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foco"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute left-1 top-1 size-4 rounded-full bg-texto-suave transition-transform peer-checked:translate-x-5 peer-checked:bg-texto-sobre-accion forced-colors:bg-[CanvasText] peer-checked:forced-colors:bg-[HighlightText] peer-disabled:opacity-60"
      />
    </span>
  )
}
