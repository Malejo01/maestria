'use client'

import { useEffect, useReducer, useRef } from 'react'
import { Anuncio } from '@/components/sistema/anuncio'
import { colaDeGuardadoPara } from '@/hooks/use-pendientes-de-guardado'
import { listarPendientes } from '@/lib/guardado-pendiente'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/** Las tareas de esta persona terminadas y todavía sin mandar. */
function sinMandar(viewerId: string): number {
  try {
    return listarPendientes(window.localStorage, viewerId).filter((p) => p.cuerpo.assignmentId).length
  } catch {
    return 0
  }
}

/** EQD3.1 · Sin la lista a la vista, dice que la entrega no se perdió. Cuando una sale, avisa para releer las tareas. */
export function EntregaEnElEquipo({ viewerId, sinLista, alMandarse }: { viewerId: string; sinLista: boolean; alMandarse: () => void }) {
  const [, redibujar] = useReducer((n: number) => n + 1, 0)
  const alMandarseRef = useRef(alMandarse)
  useEffect(() => {
    alMandarseRef.current = alMandarse
  })
  useEffect(() => {
    const cola = colaDeGuardadoPara(viewerId)
    let habia = sinMandar(viewerId)
    const desuscribir = cola.suscribir(() => {
      const hay = sinMandar(viewerId)
      const salio = hay < habia
      habia = hay
      redibujar()
      if (salio) alMandarseRef.current()
    })
    const reintentar = () => cola.reintentarTodos()
    window.addEventListener('online', reintentar)
    reintentar()
    return () => {
      desuscribir()
      window.removeEventListener('online', reintentar)
    }
  }, [viewerId])

  // Solo se mira el equipo con la lista caída, que nunca pasa en el servidor.
  const cuantas = sinLista ? sinMandar(viewerId) : 0
  const texto = cuantas > 0 ? T.entregaGuardada(cuantas) : null
  return (
    <>
      <Anuncio texto={texto} />
      {texto && (
        <p aria-hidden="true" data-entrega-guardada="" className="nota rounded-lg border border-borde bg-superficie-suave px-3 py-2 text-texto">
          {texto}
        </p>
      )}
    </>
  )
}
