import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * AG4 · Un estado vacío del sistema: qué es esta pantalla (título), para qué
 * sirve (detalle) y el primer paso (acción, un botón o un link). Ninguna
 * lista principal queda en blanco cuando no hay datos.
 */
export function EstadoVacio({
  titulo,
  detalle,
  accion,
  nivel = 'h2',
  className,
  ...resto
}: {
  titulo: string
  detalle?: string
  accion?: ReactNode
  /** `h1` cuando el estado vacío es todo lo que dice la pantalla (un link vencido): la página no queda sin h1. */
  nivel?: 'h1' | 'h2' | 'h3' | 'p'
  className?: string
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'title' | 'className'>) {
  const Titulo = nivel
  return (
    <div className={cn('rounded-lg border border-borde bg-superficie-tarjeta p-6', className)} data-estado-vacio {...resto}>
      <Titulo className="titulo-m text-texto">{titulo}</Titulo>
      {detalle && <p className="cuerpo-s mt-1 max-w-prose text-texto-suave">{detalle}</p>}
      {accion && <div className="mt-4 flex flex-wrap gap-2">{accion}</div>}
    </div>
  )
}
