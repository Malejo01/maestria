import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { cn } from '@/lib/utils'

/**
 * COM9c · El `<summary>` de un `<details class="group">` con chevron que gira al abrir (CSS, sin giro con movimiento reducido).
 * `<details>` ya anuncia expandido/contraído; el triángulo nativo se oculta para no duplicar el indicador.
 */
export function ResumenDesplegable({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <summary className={cn('list-none [&::-webkit-details-marker]:hidden', className)}>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronDown
        className="ml-2 size-4 shrink-0 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        aria-hidden="true"
        strokeWidth={TRAZO_ICONO}
      />
    </summary>
  )
}
