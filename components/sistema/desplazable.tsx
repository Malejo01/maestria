'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { cn } from '@/lib/utils'

/**
 * AG · Un contenedor que se desplaza en horizontal y avisa cuando todavía hay
 * más a la derecha (una flecha con un borde que corta lo que queda debajo, sin degradé ni máscara: el sistema no los usa; COM9d). La flecha
 * es sólo un indicio visual; el contenido sigue siendo alcanzable con teclado
 * y con el dedo.
 */
export function Desplazable({
  children,
  className,
  indicio = 'Hay más a la derecha',
  etiqueta,
}: {
  children: ReactNode
  className?: string
  indicio?: string
  /** Con nombre, el área se vuelve una región alcanzable con teclado (axe: scrollable-region-focusable). */
  etiqueta?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [hayMas, setHayMas] = useState(false)

  const medir = useCallback(() => {
    const el = ref.current
    if (!el) return
    setHayMas(el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    medir()
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir)
    observador?.observe(el)
    // El contenido también cambia (pestañas que aparecen, cuentas que llegan): se mide cuando cambia su tamaño o sus hijos.
    if (el.firstElementChild) observador?.observe(el.firstElementChild)
    const cambios = typeof MutationObserver === 'undefined' ? null : new MutationObserver(medir)
    cambios?.observe(el, { childList: true, subtree: true, characterData: true })
    window.addEventListener('resize', medir)
    return () => {
      observador?.disconnect()
      cambios?.disconnect()
      window.removeEventListener('resize', medir)
    }
  }, [medir])

  return (
    <div className="relative min-w-0 max-w-full">
      <div
        ref={ref}
        onScroll={medir}
        // CW5: al enfocar algo que quedo medio fuera de la tira (Tab), se desplaza lo justo para verlo entero; Chromium no lo hace si se ve en parte.
        onFocusCapture={(e) => {
          const destino = e.target as HTMLElement
          if (typeof destino.scrollIntoView !== 'function') return
          const sinMovimiento = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          destino.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
        }}
        className={cn(
          // `relative`: lo posicionado adentro (el texto `sr-only` de una tabla) se contiene en el área que se desplaza y no ensancha la página.
          'relative max-w-full overflow-x-auto scroll-pr-8',
          etiqueta && 'rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco',
          className,
        )}
        data-desplazable
        {...(etiqueta ? { role: 'region', 'aria-label': etiqueta, tabIndex: 0 } : {})}
      >
        {children}
      </div>
      {hayMas && (
        <span
          aria-hidden="true"
          title={indicio}
          data-hay-mas
          className="pointer-events-none absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-md border-l border-borde bg-superficie-tarjeta text-texto"
        >
          <ChevronRight className="size-4" strokeWidth={TRAZO_ICONO} />
        </span>
      )}
    </div>
  )
}
