import type { AnchorHTMLAttributes } from 'react'
import { ExternalLink } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { ENLACE_EXTERNO } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * LS450 · Un enlace que abre otra pestaña (`target="_blank"`): siempre `rel="noopener noreferrer"`, con el aviso para el
 * lector de pantalla («se abre en otra pestaña») y el ícono del sistema. Es el único lugar donde aparece `target="_blank"`
 * (lo exige `tests/enlaces-externos.test.ts`): el resto de la app usa este componente.
 *
 *  - `destino`: a dónde va, cuando el texto no lo dice («WhatsApp»); se suma al aviso.
 *  - `conIcono={false}`: cuando el enlace ya trae su ícono.
 *  - `sinAviso`: cuando el aviso ya está a la vista en otro texto del enlace.
 * Con `aria-label` propio el aviso se suma a la etiqueta (un `aria-label` reemplaza al contenido y el aviso se perdería).
 * Va con `<Boton asChild>` como cualquier `<a>`.
 */
export function EnlaceExterno({
  children,
  className,
  conIcono = true,
  sinAviso = false,
  destino,
  'aria-label': etiqueta,
  ...resto
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'target' | 'rel'> & { conIcono?: boolean; sinAviso?: boolean; destino?: string }) {
  const aviso = destino ? ENLACE_EXTERNO.conDestino(destino) : ENLACE_EXTERNO.aviso
  return (
    <a
      {...resto}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={etiqueta && !sinAviso ? `${etiqueta} (${aviso})` : etiqueta}
      className={cn(conIcono && 'inline-flex items-center gap-1.5', className)}
    >
      {children}
      {conIcono && <ExternalLink className="size-4 shrink-0" aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
      {!etiqueta && !sinAviso && <span className="sr-only"> ({aviso})</span>}
    </a>
  )
}
