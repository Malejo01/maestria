'use client'

import { useEffect, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import type { PreguntaMasErrada } from '@/lib/preguntas-de-la-tarea'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'

const T = PAGINA_DEL_GRUPO.tareas.masErradas

/**
 * CL3 · «Las que más erraron»: hasta 5 preguntas de la tarea, con cuántos del grupo las erraron en el primer intento.
 * Llega bajo la tabla: mientras carga no ocupa lugar, así que lo ya dibujado no salta. Sin nombres.
 */
export function PreguntasDeLaTarea({ grupoId, tareaId }: { grupoId: number; tareaId: number }) {
  const [preguntas, setPreguntas] = useState<PreguntaMasErrada[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ preguntas?: PreguntaMasErrada[] }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}/preguntas`).then((respuesta) => {
      if (!vigente) return
      if ('error' in respuesta) {
        // Una sesión vencida ya la avisa la franja global.
        setError(errorParaMostrar(respuesta) !== null)
      } else {
        setError(false)
        setPreguntas(Array.isArray(respuesta.data.preguntas) ? respuesta.data.preguntas : [])
      }
    })
    return () => {
      vigente = false
    }
  }, [grupoId, tareaId])

  if (error) return <p className="cuerpo-s text-texto-suave">{T.error}</p>
  if (!preguntas) return null

  return (
    <section aria-labelledby={`mas-erradas-${tareaId}`} className="flex flex-col gap-2">
      <h4 id={`mas-erradas-${tareaId}`} className="cuerpo-s font-bold text-texto">{T.titulo}</h4>
      {preguntas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
      ) : (
        <ol role="list" className="flex flex-col gap-2">
          {preguntas.map((p) => (
            <li key={p.indice} className="rounded-lg border border-borde p-3">
              <p className="cuerpo-s font-medium text-texto">{p.consigna}</p>
              {p.tema && <p className="nota text-texto-suave">{T.tema(p.tema)}</p>}
              <p className="cuerpo-s font-semibold text-texto">{T.cuantos(p.erraron, p.de)}</p>
              {p.correcta && <p className="nota text-texto-suave">{T.correcta(p.correcta)}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
