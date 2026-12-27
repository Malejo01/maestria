'use client'

import { nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { ChevronDown, TrendingUp } from 'lucide-react'
import { useMemo, useState, type ElementType } from 'react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { notaConEscala } from '@/lib/nota'
import { MI_PROGRESO } from '@/lib/textos'
import type { TopicMastery } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * AF4: la mejor nota por tema, agrupada por materia. Cada materia se pliega
 * con un botón (`aria-expanded`); arranca abierta la primera y las demás
 * cerradas. Dentro, del tema más flojo al más firme: lo que conviene mirar
 * primero.
 */
export function DominioPorTema({
  temas,
  iconoDe,
  materia: filtro = 'all',
}: {
  temas: TopicMastery[]
  iconoDe: (materia: string) => ElementType
  /** La materia elegida en los filtros de arriba ('all': todas). Si no tiene temas con nota, se dice. */
  materia?: string
}) {
  const grupos = useMemo(() => {
    const porMateria = new Map<string, TopicMastery[]>()
    for (const tema of temas) porMateria.set(tema.subject, [...(porMateria.get(tema.subject) ?? []), tema])
    const todos = [...porMateria.entries()].map(([materia, lista]) => ({
      materia,
      temas: [...lista].sort((a, b) => Number(a.max_score) - Number(b.max_score)),
    }))
    return filtro === 'all' ? todos : todos.filter((g) => g.materia === filtro)
  }, [temas, filtro])
  // Lo que el alumno abrió o cerró a mano; mientras no toque una materia, manda el valor por defecto
  // (sólo la primera abierta), que se deriva de los datos y no del primer render.
  const [manual, setManual] = useState<Record<string, boolean>>({})

  // Sin ningún tema con nota en toda la cuenta, la sección no se dibuja.
  if (temas.length === 0) return null

  function alternar(materia: string, abiertaAhora: boolean) {
    setManual((actual) => ({ ...actual, [materia]: !abiertaAhora }))
  }

  return (
    <section aria-labelledby="dominio-por-tema" className="flex flex-col gap-3">
      <h2 id="dominio-por-tema" className="cuerpo font-bold text-texto">
        {MI_PROGRESO.dominio}
      </h2>
      <p className="nota -mt-2 text-texto-suave">{MI_PROGRESO.dominioDetalle}</p>
      {grupos.length === 0 && <p className="cuerpo-s text-texto-suave">{MI_PROGRESO.sinTemasEnLaMateria(filtro)}</p>}
      <div className="flex flex-col gap-3">
        {grupos.map(({ materia, temas: lista }, i) => {
          const Icono = iconoDe(materia)
          const abierta = manual[materia] ?? i === 0
          const idLista = `dominio-${i}`
          return (
            <div key={materia} className="rounded-lg border border-borde bg-superficie-tarjeta">
              <button
                type="button"
                aria-expanded={abierta}
                // AL2: sin aria-label; el nombre accesible es el texto visible (materia y cantidad de temas), WCAG 2.5.3.
                aria-controls={abierta ? idLista : undefined}
                onClick={() => alternar(materia, abierta)}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-superficie-suave text-accion">
                  <Icono aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                </span>
                <span title={materia} className="cuerpo-s min-w-0 flex-1 truncate font-semibold text-texto">
                  {materia}
                </span>
                {/* El espacio separa materia y cantidad en el nombre accesible. */}{' '}
                <span className="nota shrink-0 text-texto-suave">{MI_PROGRESO.cantidadDeTemas(lista.length)}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn('size-5 shrink-0 text-texto-suave transition-transform', abierta && 'rotate-180')}
                  strokeWidth={TRAZO_ICONO}
                />
              </button>
              {/* Plegada no está en el árbol; por eso aria-controls sólo se pone con la lista abierta. */}
              {abierta && (
              <ul role="list" id={idLista} className="flex flex-col border-t border-borde">
                  {lista.map((tema) => (
                    <li key={`${tema.subject}-${tema.topic_id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-borde p-3 last:border-b-0">
                      <span className="cuerpo-s min-w-0 flex-1 basis-32 break-words text-texto">{nombreDeTemaParaAlumno(tema.topic_name)}</span>
                      <span className="ml-auto shrink-0 text-right">
                        <span className="flex items-center justify-end gap-1 font-bold text-accion">
                          <TrendingUp aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                          <span className="cuerpo-s">{MI_PROGRESO.tuMejorVez(notaConEscala(tema.max_score))}</span>
                        </span>
                        <span className="nota text-texto-suave">{MI_PROGRESO.intentos(Number(tema.attempts_count))}</span>
                      </span>
                    </li>
                  ))}
              </ul>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
