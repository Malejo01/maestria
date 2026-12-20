'use client'

import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { AUTODIDACTA as T } from '@/lib/textos'
import { alternarTema, alternarUnidad, cuenta, estadoDeUnidad, listaAcotada, type Seleccion, type UnidadLeida } from '@/lib/temario-elegido'

interface Props {
  unidades: UnidadLeida[]
  seleccion: Seleccion
  alCambiar: (siguiente: Seleccion) => void
  /** CG2 · Lectura por el método simple: aviso arriba y la lista abierta. */
  simple?: boolean
  /** CH1 · Editar los temas de una materia ya creada: la misma lista, con otros textos y la marca «Quitado». */
  textos?: { resumen: string; ayuda: string; lista: string; contador: (unidades: number, temas: number) => string; quitado: string }
  /** CH1 · La lista abierta desde el principio (sin ser la lectura simple). */
  abierta?: boolean
  /** CH1 · Qué temas estaban quitados antes de abrir la lista (por posición de unidad y de tema). */
  estabaQuitado?: (unidad: number, tema: number) => boolean
}

// `group`: con el fondo de hover, el texto desmarcado (texto-suave, 4,45:1 sobre superficie-suave) pasa a texto pleno.
const FILA = 'group flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-2 py-1 hover:bg-superficie-suave'
const CASILLA = 'shrink-0 accent-[var(--accion)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco'

/** BI7e + CG2: lo que se leyó del programa, para revisarlo y desmarcar lo que sobra antes de crear la materia. */
export function LoLeido({ unidades, seleccion, alCambiar, simple = false, textos, abierta = simple, estabaQuitado }: Props) {
  const resumen = textos?.resumen ?? T.verLoLeido
  const ayuda = textos?.ayuda ?? T.loLeido.ayuda
  const nombreDeLaLista = textos?.lista ?? T.loLeido.listaDeTemas
  const contador = textos?.contador ?? T.loLeido.vasACrear
  const id = useId()
  const total = cuenta(unidades, seleccion)
  const acotada = listaAcotada(unidades)
  return (
    <div className="space-y-3">
      {simple && (
        <p role="note" data-lectura-simple className="cuerpo-s rounded-md border border-borde bg-superficie-tarjeta p-3 text-texto">
          {T.loLeido.avisoSimple}
        </p>
      )}
      <details open={abierta} className="group rounded-md border border-borde bg-superficie-tarjeta p-3">
        <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold text-texto">
          {resumen}
          <ChevronDown aria-hidden="true" className="size-5 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
        </summary>
        <p className="nota mt-2 text-texto-suave">{ayuda}</p>
        <div data-lista-de-temas data-lista-acotada={acotada ? '' : undefined} className={acotada ? 'mt-2 max-h-80 overflow-y-auto pr-1' : 'mt-2'} tabIndex={acotada ? 0 : undefined} role={acotada ? 'region' : undefined} aria-label={acotada ? nombreDeLaLista : undefined}>
        <ul role="list" className="space-y-3">
          {unidades.map((u, i) => {
            const idUnidad = `${id}-u${i}`
            return (
              <li key={`${i}-${u.name}`} className="min-w-0">
                <label className={FILA}>
                  {/* CG7b: «indeterminate» solo se pone por ref; la casilla nativa se anuncia como «mixta», sin aria-checked. */}
                  <input
                    type="checkbox"
                    className={`size-5 ${CASILLA}`}
                    ref={(el) => {
                      if (el) el.indeterminate = estadoDeUnidad(seleccion, i) === 'algo'
                    }}
                    checked={estadoDeUnidad(seleccion, i) !== 'nada'}
                    onChange={() => alCambiar(alternarUnidad(seleccion, i))}
                  />
                  <span id={idUnidad} className="cuerpo-s min-w-0 break-words font-semibold text-texto">
                    {u.name}
                  </span>
                </label>
                <ul role="list" aria-labelledby={idUnidad} className="cuerpo-s space-y-0.5 pl-6">
                  {u.topics.map((t, j) => {
                    const marcado = seleccion.temas[i]?.[j] ?? false
                    return (
                    <li key={`${j}-${t.name}`}>
                      <label className={FILA}>
                        <input type="checkbox" className={`size-5 ${CASILLA}`} checked={marcado} onChange={() => alCambiar(alternarTema(seleccion, i, j))} />
                        <span data-desmarcado={marcado ? undefined : ''} className={`min-w-0 break-words ${marcado ? 'text-texto' : 'text-texto-suave line-through group-hover:text-texto'}`}>{t.name}</span>
                        {textos && estabaQuitado?.(i, j) && (
                          <span data-quitado className="nota shrink-0 rounded-sm border border-borde px-2 text-texto-suave">
                            {textos.quitado}
                          </span>
                        )}
                      </label>
                    </li>
                    )
                  })}
                </ul>
              </li>
            )
          })}
        </ul>
        </div>
      </details>
      <p role="status" data-vas-a-crear className={`nota py-2 text-texto ${acotada ? 'sticky bottom-0 border-t border-borde bg-superficie-tarjeta' : ''}`}>
        {contador(total.unidades, total.temas)}
      </p>
    </div>
  )
}
