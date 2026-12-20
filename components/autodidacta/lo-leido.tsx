'use client'

import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { AUTODIDACTA as T } from '@/lib/textos'
import { alternarTema, alternarUnidad, cuenta, type Seleccion, type UnidadLeida } from '@/lib/temario-elegido'

interface Props {
  unidades: UnidadLeida[]
  seleccion: Seleccion
  alCambiar: (siguiente: Seleccion) => void
  /** CG2 · Lectura por el método simple: aviso arriba y la lista abierta. */
  simple?: boolean
}

const FILA = 'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1 hover:bg-superficie-suave'
const CASILLA = 'shrink-0 accent-[var(--accion)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco'

/** BI7e + CG2: lo que se leyó del programa, para revisarlo y desmarcar lo que sobra antes de crear la materia. */
export function LoLeido({ unidades, seleccion, alCambiar, simple = false }: Props) {
  const id = useId()
  const total = cuenta(unidades, seleccion)
  return (
    <div className="space-y-2">
      {simple && (
        <p role="note" data-lectura-simple className="cuerpo-s rounded-md border border-borde bg-superficie-tarjeta p-3 text-texto">
          {T.loLeido.avisoSimple}
        </p>
      )}
      <details open={simple} className="group rounded-md border border-borde bg-superficie-tarjeta p-3">
        <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold text-texto">
          {T.verLoLeido}
          <ChevronDown aria-hidden="true" className="size-5 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
        </summary>
        <p className="nota mt-2 text-texto-suave">{T.loLeido.ayuda}</p>
        <ul role="list" className="mt-2 space-y-3">
          {unidades.map((u, i) => {
            const idUnidad = `${id}-u${i}`
            return (
              <li key={`${i}-${u.name}`} className="min-w-0">
                <label className={FILA}>
                  <input type="checkbox" className={`size-5 ${CASILLA}`} checked={seleccion.unidades[i] ?? false} onChange={() => alCambiar(alternarUnidad(seleccion, i))} />
                  <span id={idUnidad} className="cuerpo-s min-w-0 break-words font-semibold text-texto">
                    {u.name}
                  </span>
                </label>
                <ul role="list" aria-labelledby={idUnidad} className="cuerpo-s space-y-0.5 pl-6">
                  {u.topics.map((t, j) => (
                    <li key={`${j}-${t.name}`}>
                      <label className={FILA}>
                        <input type="checkbox" className={`size-5 ${CASILLA}`} checked={seleccion.temas[i]?.[j] ?? false} onChange={() => alCambiar(alternarTema(seleccion, i, j))} />
                        <span className="min-w-0 break-words text-texto-suave">{t.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ul>
      </details>
      <p role="status" data-vas-a-crear className="nota text-texto">
        {T.loLeido.vasACrear(total.unidades, total.temas)}
      </p>
    </div>
  )
}
