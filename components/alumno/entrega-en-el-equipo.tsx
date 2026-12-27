'use client'

import { useEffect, useReducer, useRef } from 'react'
import { Anuncio } from '@/components/sistema/anuncio'
import { colaDeGuardadoPara } from '@/hooks/use-pendientes-de-guardado'
import { listarPendientes, yaCerro } from '@/lib/guardado-pendiente'
import { MIS_TAREAS_ALUMNO as T, SESION_VENCIDA } from '@/lib/textos'

/** Las tareas de esta persona terminadas y todavía sin mandar. */
function pendientesDeTareas(viewerId: string) {
  try {
    return listarPendientes(window.localStorage, viewerId).filter((p) => p.cuerpo.assignmentId)
  } catch {
    return []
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
    let habia = pendientesDeTareas(viewerId).length
    const desuscribir = cola.suscribir(() => {
      const hay = pendientesDeTareas(viewerId).length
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
  const pendientes = sinLista ? pendientesDeTareas(viewerId) : []
  // Las que esperan una sesión nueva no salen solas al volver la red.
  const cerradas = pendientes.filter((p) => yaCerro(p.cierraEl)).length
  const texto =
    pendientes.length === 0
      ? null
      : !pendientes.some((p) => p.sinSesion)
        ? T.entregaGuardada(pendientes.length)
        : cerradas === pendientes.length
          ? SESION_VENCIDA.tareaCerrada(cerradas)
          : cerradas > 0
            ? SESION_VENCIDA.entregasMezcladas(cerradas)
            : T.entregaSinSesion(pendientes.length, pendientes.some((p) => p.cierra))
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
