'use client'

import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { urlDeArmarConClaves } from '@/lib/banco-a-tarea'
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
  const [repaso, setRepaso] = useState<{ materiaId: number } | null>(null)
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ preguntas?: PreguntaMasErrada[]; repaso?: { materiaId?: number } | null }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}/preguntas`).then((respuesta) => {
      if (!vigente) return
      if ('error' in respuesta) {
        // Una sesión vencida ya la avisa la franja global.
        setError(errorParaMostrar(respuesta) !== null)
      } else {
        setError(false)
        setPreguntas(Array.isArray(respuesta.data.preguntas) ? respuesta.data.preguntas : [])
        const materiaId = respuesta.data.repaso?.materiaId
        setRepaso(typeof materiaId === 'number' && Number.isInteger(materiaId) && materiaId > 0 ? { materiaId } : null)
      }
    })
    return () => {
      vigente = false
    }
  }, [grupoId, tareaId, intento])

  const mostrarSeccion = Boolean(preguntas) || error

  // CM3: solo las que tienen clave (el servidor la da si la consigna sigue siendo la misma).
  const conClave = repaso && preguntas ? preguntas.filter((p): p is PreguntaMasErrada & { clave: string } => typeof p.clave === 'string') : []

  return (
    <>
      {/* Región siempre montada desde el primer render (también cargando): vacía no ocupa lugar, y el texto del error entra con ella ya existente (se anuncia). */}
      <div role="status" className="empty:sr-only">
        {error && <p className="cuerpo-s mt-4 text-texto-suave">{T.error}</p>}
      </div>
      {mostrarSeccion && (
    <section aria-labelledby={`mas-erradas-${tareaId}`} className="mt-4 flex flex-col gap-2 border-t border-borde pt-4">
      <h4 id={`mas-erradas-${tareaId}`} className="cuerpo-s font-bold text-texto">{T.titulo}</h4>
      {error && (
        <div>
          <Boton variante="secundario" className="min-h-11" onClick={() => {
              // El error se limpia al reintentar: si vuelve a fallar, el texto entra de nuevo en la región y se anuncia.
              setError(false)
              setIntento((n) => n + 1)
            }} data-probar-de-nuevo>
            {T.probarDeNuevo}
          </Boton>
        </div>
      )}
      {!preguntas ? null : preguntas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
      ) : (
        <ol role="list" className="flex flex-col gap-2">
          {preguntas.map((p) => (
            <li key={p.indice} className="rounded-lg border border-borde p-3">
              <p className="cuerpo font-semibold text-texto">{T.cuantos(p.erraron, p.de)}</p>
              <p className="cuerpo-s text-texto line-clamp-2" title={p.consigna}>{p.consigna}</p>
              {p.tema && <p className="nota text-texto-suave">{T.tema(p.tema)}</p>}
              {p.correcta && (
                <p className="nota flex items-start gap-1.5 text-texto">
                  <Check className="size-4 shrink-0 text-logrado" aria-hidden />
                  <span>{T.correcta(p.correcta)}</span>
                </p>
              )}
              {p.masElegida && (
                <p className="nota flex items-start gap-1.5 text-texto" data-mas-elegida>
                  <X className="size-4 shrink-0 text-flojo" aria-hidden />
                  <span>{T.masElegida(p.masElegida.texto, p.masElegida.veces, p.erraron)}</span>
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      {repaso && conClave.length > 0 && (
        <div className="flex flex-col gap-1">
          <p id={`armar-repaso-ayuda-${tareaId}`} className="nota text-texto-suave">{T.armarRepasoAyuda}</p>
          <Boton variante="secundario" asChild>
            <Link href={urlDeArmarConClaves(repaso.materiaId, conClave.map((p) => p.clave), conClave.flatMap((p) => (p.tema ? [p.tema] : [])), 'repaso')} data-armar-repaso aria-describedby={`armar-repaso-ayuda-${tareaId}`}>
              {T.armarRepaso(conClave.length)}
            </Link>
          </Boton>
        </div>
      )}
    </section>
      )}
    </>
  )
}
