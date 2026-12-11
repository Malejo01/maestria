import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * LS226 · La marca de lo elegido para los `Boton` con `aria-pressed` (los «Sí / No» de compartir, los puntajes y
 * «Sí / Tal vez / No» de la encuesta), igual que el tilde de `Opcion` (LS205): decorativa (`aria-hidden`), con
 * el color del texto del botón para que se lea sobre el relleno. `aria-pressed` sigue siendo lo que anuncia el estado.
 *
 *  - en línea: antes del texto, con su lugar siempre reservado (`invisible` si no está elegido): elegir no
 *    cambia el ancho del botón (LS205b);
 *  - en esquina: arriba a la derecha, sin ocupar lugar (para botones de un número, que no tienen espacio de sobra).
 *    El botón tiene que ser `relative`.
 */
export function TildeElegido({ elegido, enEsquina = false }: { elegido: boolean; enEsquina?: boolean }) {
  if (enEsquina) {
    return elegido ? <Check aria-hidden="true" data-opcion-elegida="true" className="absolute right-1 top-1 size-3" /> : null
  }
  return <Check aria-hidden="true" data-opcion-elegida={elegido ? 'true' : 'false'} className={cn('mr-1.5 size-4 shrink-0', !elegido && 'invisible')} />
}
