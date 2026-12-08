import type { ReactNode } from 'react'
import { NotaConEscala } from '@/components/nota-con-escala'
import { MI_PROGRESO } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * AF4: los números de arriba de «Lo que hice», como la fila de resumen del
 * grupo del docente: el valor grande y su etiqueta. El promedio sólo aparece
 * con una materia elegida (ver la nota en la página).
 */
export function ResumenDelProgreso({
  total,
  promedio,
  notaDeTareas = null,
  materia,
  aReforzar,
}: {
  total: number
  /** Promedio de la práctica (sin tareas). */
  promedio: number | null
  /** AK3 · La nota de las tareas, aparte del promedio de práctica. */
  notaDeTareas?: number | null
  materia: string
  aReforzar: number
}) {
  const filas: { valor: ReactNode; etiqueta: string; detalle?: string }[] = [
    { valor: String(total), etiqueta: MI_PROGRESO.cuestionarios },
    ...(notaDeTareas !== null
      ? [{ valor: <NotaConEscala nota={notaDeTareas} />, etiqueta: MI_PROGRESO.resumen.notaDeTareas, detalle: materia === 'all' ? undefined : materia }]
      : []),
    ...(promedio !== null
      ? [{ valor: <NotaConEscala nota={promedio} />, etiqueta: MI_PROGRESO.resumen.promedio, detalle: materia }]
      : []),
    { valor: String(aReforzar), etiqueta: MI_PROGRESO.resumen.aReforzar },
  ]
  return (
    <dl aria-label={MI_PROGRESO.resumen.etiqueta} className={cn('grid gap-3', filas.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : filas.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
      {filas.map((fila) => (
        <div key={fila.etiqueta} className="rounded-lg border border-borde bg-superficie-tarjeta p-3">
          <dd className="titulo-m tabular-nums text-texto">{fila.valor}</dd>
          <dt className="nota text-texto-suave">{fila.etiqueta}</dt>
          {fila.detalle && <dd className="nota break-words font-semibold text-texto">{fila.detalle}</dd>}
        </div>
      ))}
    </dl>
  )
}
