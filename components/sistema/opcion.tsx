import type { ButtonHTMLAttributes } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Una opción entre varias (año, materia, complejidad, nivel): un botón con
 * `aria-pressed`, no un radio, porque el estado lo lleva la pantalla. Mismo
 * patrón que los chips de «Agregar alumno».
 *
 *  - chip:    una palabra o dos, en fila.
 *  - tarjeta: una opción con ícono y subtítulo, que ocupa su celda.
 *
 * Mide al menos 44 px de alto. El elegido va con `accion` y `accion-tenue`; el
 * estado no depende sólo del color: `aria-pressed` lo dice al lector y un tilde
 * (decorativo, `aria-hidden`) lo dice a la vista (LS205). En el chip el tilde va
 * antes del texto; en la tarjeta, arriba a la derecha, sin mover nada.
 */
type Forma = 'chip' | 'tarjeta'

const FORMAS: Record<Forma, string> = {
  chip: 'cuerpo-s min-h-11 max-w-full items-center justify-center rounded-md px-4 font-semibold',
  tarjeta: 'relative flex-col items-start rounded-lg p-4 text-left',
}

export function Opcion({
  activa,
  forma = 'chip',
  className,
  children,
  ...resto
}: { activa: boolean; forma?: Forma } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed'>) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      className={cn(
        'inline-flex border text-texto transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco disabled:cursor-not-allowed disabled:opacity-60',
        forma === 'tarjeta' && 'w-full',
        FORMAS[forma],
        activa ? 'border-accion bg-accion-tenue' : 'border-borde-fuerte bg-superficie-tarjeta hover:border-texto',
        className,
      )}
      {...resto}
    >
      {activa && <Check aria-hidden="true" data-opcion-elegida className={forma === 'tarjeta' ? 'absolute right-3 top-3 size-4 text-accion' : 'mr-1.5 size-4 shrink-0 text-accion'} />}
      {children}
    </button>
  )
}
