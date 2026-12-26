import type { ReactNode } from 'react'
import { NotaConEscala } from '@/components/nota-con-escala'
import { MI_PROGRESO, NOTA_PARCIAL } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * AF4: los números de arriba de «Lo que hice», como la fila de resumen del
 * grupo del docente: el valor grande y su etiqueta. La nota de tareas sólo aparece
 * con una materia elegida (ver la nota en la página).
 */
export function ResumenDelProgreso({
  total,
  practicasHechas = 0,
  notaDeTareas = null,
  porCorregir = 0,
  materia,
  aReforzar,
}: {
  /** L6 · Solo intentos de tareas (con `assignment_id`). */
  total: number
  /** BK7 · Los intentos sin tarea (práctica libre y «Me preparo solo»): no llevan nota y no entran en `total`. */
  practicasHechas?: number
  /** L6 · La nota sale solo de las tareas (C18: la práctica no lleva nota). */
  notaDeTareas?: number | null
  /** EQB40.1b · Respuestas sin corregir que pueden cambiar esa nota. */
  porCorregir?: number
  materia: string
  aReforzar: number
}) {
  const filas: { valor: ReactNode; etiqueta: string; detalle?: string; pendiente?: string }[] = [
    // Sin nada con nota y con prácticas hechas, «Tareas con nota: 0» es ruido: solo se muestra «Prácticas hechas».
    ...(total > 0 || practicasHechas === 0 ? [{ valor: String(total), etiqueta: MI_PROGRESO.cuestionarios }] : []),
    ...(practicasHechas > 0 ? [{ valor: String(practicasHechas), etiqueta: MI_PROGRESO.practicasHechas }] : []),
    ...(notaDeTareas !== null
      ? [{ valor: <NotaConEscala nota={notaDeTareas} />, etiqueta: MI_PROGRESO.resumen.notaDeTareas, detalle: materia === 'all' ? undefined : materia, pendiente: porCorregir > 0 ? NOTA_PARCIAL.tuDocente(porCorregir) : undefined }]
      : []),
    { valor: String(aReforzar), etiqueta: MI_PROGRESO.resumen.aReforzar },
  ]
  const resumen = (
    <dl aria-label={MI_PROGRESO.resumen.etiqueta} className={cn('grid gap-3', filas.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : filas.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
      {filas.map((fila) => (
        <div key={fila.etiqueta} className="rounded-lg border border-borde bg-superficie-tarjeta p-3">
          <dd className="titulo-m tabular-nums text-texto">{fila.valor}</dd>
          <dt className="nota text-texto-suave">{fila.etiqueta}</dt>
          {fila.detalle && <dd className="nota break-words font-semibold text-texto">{fila.detalle}</dd>}
          {fila.pendiente && <dd className="nota text-texto">{fila.pendiente}</dd>}
        </div>
      ))}
    </dl>
  )
  // L8-0a: sin nota a la vista (todo sin corregir), lo pendiente no tiene tarjeta donde colgarse y va debajo.
  if (notaDeTareas !== null || porCorregir <= 0) return resumen
  return (
    <div className="flex flex-col gap-2">
      {resumen}
      <p className="nota text-texto">{NOTA_PARCIAL.sinNota(porCorregir)}</p>
    </div>
  )
}
