import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import type { Miga } from '@/lib/migas'
import { MIGAS } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * AG2 · Las migas: dónde está parada la persona y cómo volver a cada nivel.
 * Los padres son links del tamaño de un toque; el último, la pantalla actual.
 */
export function Migas({ migas, className }: { migas: Miga[]; className?: string }) {
  return (
    <nav aria-label={MIGAS.etiqueta} className={cn('self-start', className)}>
      <ol role="list" className="flex flex-wrap items-center gap-x-1">
        {migas.map((miga, i) => (
          <li key={`${miga.etiqueta}-${i}`} className="flex items-center gap-1">
            {i > 0 && <ChevronRight aria-hidden="true" className="size-4 text-texto-suave" strokeWidth={TRAZO_ICONO} />}
            {miga.href ? (
              <Link href={miga.href} className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-texto-suave hover:text-texto">
                {miga.etiqueta}
              </Link>
            ) : (
              <span aria-current="page" className="cuerpo-s min-w-0 break-words font-semibold text-texto">
                {miga.etiqueta}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
