'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { RespuestaDeAvisos } from '@/lib/avisos/tipos'
import { pedirJson } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/**
 * EQD3.3 · La lista de tareas: las últimas `cerradas` (ya vienen al final) se pliegan. EQD6.2: desde la posición `abiertas`
 * no se pueden hacer y van bajo su título, plegadas o no.
 */
export function ListaDeTareas({ abiertas, cerradas, intentos, children }: { abiertas: number; cerradas: number; intentos: string[][]; children: ReactNode[] }) {
  const corte = children.length - cerradas
  return (
    <>
      {abiertas > 0 && (
        <ul role="list" className="flex flex-col gap-3">
          {children.slice(0, abiertas)}
        </ul>
      )}
      {abiertas < children.length && <h2 className="titulo-m pt-3 text-texto">{T.cerradas}</h2>}
      {corte > abiertas && (
        <ul role="list" className="flex flex-col gap-3">
          {children.slice(abiertas, corte)}
        </ul>
      )}
      {cerradas > 0 && (
        <TareasCerradas cantidad={cerradas} intentos={intentos}>
          {children.slice(corte)}
        </TareasCerradas>
      )}
    </>
  )
}

/**
 * EQD3.3 · Las tareas cerradas, plegadas. Lo que hay adentro para ver se dice afuera: resultados, y las correcciones que la
 * campanita todavía tiene sin leer (`/api/avisos`, que solo se pide si hay plegado).
 */
function TareasCerradas({ cantidad, intentos, children }: { cantidad: number; intentos: string[][]; children: ReactNode }) {
  const [sinLeer, setSinLeer] = useState<string[]>([])
  useEffect(() => {
    let vigente = true
    void pedirJson<RespuestaDeAvisos>('/api/avisos').then((r) => {
      if (!vigente || 'error' in r || !Array.isArray(r.data.avisos)) return
      setSinLeer(r.data.avisos.filter((a) => a.noLeido).map((a) => a.href))
    })
    return () => {
      vigente = false
    }
  }, [])
  // Cuántas tareas tienen algo sin leer, en cualquiera de sus intentos.
  const corregidas = intentos.filter((ids) => ids.some((id) => sinLeer.includes(`/history?intento=${id}`))).length
  return (
    <details data-cerradas="" className="group rounded-lg border border-borde bg-superficie-tarjeta px-4">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2">
        <span className="flex min-w-0 flex-col">
          <span className="cuerpo-s font-semibold text-texto">{T.verCerradas(cantidad)}</span>
          {corregidas > 0 ? (
            <span className="nota font-bold text-accion">{T.cerradasConCorreccion(corregidas)}</span>
          ) : (
            intentos.length > 0 && <span className="nota text-texto-suave">{T.cerradasConResultado}</span>
          )}
        </span>
        <ChevronDown aria-hidden="true" className="size-5 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
      </summary>
      <ul role="list" className="flex flex-col gap-3 pb-4 pt-1">
        {children}
      </ul>
    </details>
  )
}
