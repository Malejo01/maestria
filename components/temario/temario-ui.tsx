import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { cn } from '@/lib/utils'

/** La superficie de cada bloque del armado: borde, sin sombra, sobre `superficie-tarjeta`. */
export function Superficie({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn('flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4', className)}>
      {children}
    </section>
  )
}

/**
 * Un bloque del armado que se abre y se cierra. El encabezado es un botón de
 * al menos 44 px con `aria-expanded`; el contenido sólo está en el árbol abierto.
 */
export function SeccionPlegable({
  titulo,
  detalle,
  abierta,
  onAlternar,
  children,
}: {
  titulo: string
  detalle: string
  abierta: boolean
  onAlternar: () => void
  children: ReactNode
}) {
  const Chevron = abierta ? ChevronDown : ChevronRight
  return (
    <Superficie>
      <h3>
        <button
          type="button"
          aria-expanded={abierta}
          onClick={onAlternar}
          className="flex min-h-11 w-full items-center gap-2 rounded-md text-left"
        >
          <Chevron aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4 shrink-0 text-texto-suave" />
          <span className="min-w-0">
            <span className="cuerpo-l block text-texto">{titulo}</span>
            <span title={detalle} className="nota line-clamp-2 break-words text-texto-suave">{detalle}</span>
          </span>
        </button>
      </h3>
      {abierta && children}
    </Superficie>
  )
}
