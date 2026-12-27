'use client'

import { BOTONES_QUE_PARTEN } from '@/components/sistema/boton'
import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { PracticarTema } from '@/components/alumno/practicar-tema'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import { cn } from '@/lib/utils'
import type { StudentClassroom } from '@/lib/types'

const T = MIS_TAREAS_ALUMNO.secciones

/**
 * AK2 · Los temas abiertos de un grupo, agrupados por unidad en un acordeón de
 * botones (`aria-expanded`): con el temario entero abierto, 21 botones seguidos
 * a 390 px eran una pared. Cerrado por defecto, salvo que haya una sola unidad.
 */
export function TemasPorUnidad({
  classroom,
  bloqueado,
  alCambiar,
}: {
  classroom: StudentClassroom
  bloqueado: boolean
  alCambiar: (armando: boolean) => void
}) {
  const base = useId()
  const unidades = (classroom.unidadesDePractica ?? classroom.units ?? []).filter((u) => u.topics.length > 0)
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set(unidades.length === 1 ? [unidades[0].id] : []))

  const alternar = (id: string) =>
    setAbiertas((previo) => {
      const siguiente = new Set(previo)
      if (!siguiente.delete(id)) siguiente.add(id)
      return siguiente
    })

  return (
    <ul role="list" className="flex flex-col gap-2" data-temas-por-unidad="">
      {unidades.map((unidad, n) => {
        const abierta = abiertas.has(unidad.id)
        const panel = `${base}-${n}`
        return (
          <li key={unidad.id} className="rounded-md border border-borde">
            <h4 className="m-0">
              <button
                type="button"
                data-unidad-toggle=""
                aria-expanded={abierta}
                aria-controls={panel}
                onClick={() => alternar(unidad.id)}
                className="cuerpo-s flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left font-bold text-texto"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {unidad.name} <span className="font-normal text-texto-suave">· {T.cantidadDeTemas(unidad.topics.length)}</span>
                </span>
                <ChevronDown aria-hidden="true" strokeWidth={TRAZO_ICONO} className={cn('size-4 shrink-0 transition-transform', abierta && 'rotate-180')} />
              </button>
            </h4>
            {abierta && (
              <ul role="list" id={panel} className="grid gap-2 px-3 pb-3 sm:grid-cols-2">
                {unidad.topics.map((tema) => (
                  <li key={tema.id} className={cn('min-w-0 [overflow-wrap:anywhere]', BOTONES_QUE_PARTEN)}>
                    <PracticarTema classroom={classroom} tema={{ id: tema.id, name: tema.name }} soloTema bloqueado={bloqueado} alCambiar={alCambiar} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}
