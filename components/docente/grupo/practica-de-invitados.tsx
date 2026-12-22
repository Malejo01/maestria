'use client'

import { useCallback, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import { Boton } from '@/components/sistema/boton'
import { GUARDADO_DEL_RESULTADO, PRACTICA_SIN_CUENTA, vocabularioDe, type Vocabulario } from '@/lib/textos'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

const T = PRACTICA_SIN_CUENTA.docente

/**
 * AG8 · La práctica de invitados de un grupo, en la configuración del grupo.
 * Es una opción secundaria (no es acción principal ni recomendada): una casilla
 * chica al pie, prendida por defecto. Sin la migración 055 no se dibuja nada y
 * la práctica de invitados sigue prendida (la válvula está en el servidor).
 */
export function PracticaDeInvitados({
  grupoId,
  particular = false,
  vocabulario: v = vocabularioDe(null),
}: {
  grupoId: number
  particular?: boolean
  /** EQB18.3 · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
}) {
  const [estado, setEstado] = useState<{ disponible: boolean; activa: boolean } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // LS336b: la lectura falló (distinto de «no está disponible»): se avisa y se puede reintentar.
  const [falloLaLectura, setFalloLaLectura] = useState(false)

  const leer = useCallback(async (v?: Vigencia) => {
    const respuesta = await pedirJson<{ disponible: boolean; activa: boolean }>(`/api/teacher/classrooms/${grupoId}/practica-invitados`)
    if (!sigueVigente(v)) return
    if ('error' in respuesta) return setFalloLaLectura(true)
    setFalloLaLectura(false)
    setEstado(respuesta.data)
  }, [grupoId])

  useCargaInicial(leer)

  async function cambiar(activa: boolean) {
    setGuardando(true)
    setError(null)
    const respuesta = await pedirJson<{ activa: boolean }>(`/api/teacher/classrooms/${grupoId}/practica-invitados`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activa }),
    })
    setGuardando(false)
    if ('error' in respuesta) return setError(T.errorAlGuardar)
    setEstado((e) => (e ? { ...e, activa: respuesta.data.activa } : e))
  }

  if (falloLaLectura) {
    return (
      <section aria-labelledby="practica-invitados" className="flex flex-col gap-2 border-t border-borde pt-4">
        <h2 id="practica-invitados" className="cuerpo-s font-bold text-texto-suave">
          {T.titulo}
        </h2>
        <div role="alert" className="nota flex flex-wrap items-center gap-2 text-texto">
          <span>{particular ? T.noSePudoLeerParticular : v(T.noSePudoLeer)}</span>
          <Boton variante="secundario" onClick={() => void leer()}>
            {GUARDADO_DEL_RESULTADO.reintentar}
          </Boton>
        </div>
      </section>
    )
  }
  if (!estado?.disponible) return null

  return (
    <section aria-labelledby="practica-invitados" className="flex flex-col gap-2 border-t border-borde pt-4">
      <h2 id="practica-invitados" className="cuerpo-s font-bold text-texto-suave">
        {T.titulo}
      </h2>
      <label htmlFor="practica-invitados-casilla" className="flex min-h-11 cursor-pointer items-start gap-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foco">
        <input
          id="practica-invitados-casilla"
          type="checkbox"
          role="switch"
          checked={estado.activa}
          disabled={guardando}
          onChange={(e) => void cambiar(e.target.checked)}
          aria-describedby="practica-invitados-detalle"
          className="mt-1 size-5 shrink-0 accent-accion"
        />
        <span className="flex flex-col gap-1">
          <span className="cuerpo-s text-texto">{T.etiqueta}</span>
          <span id="practica-invitados-detalle" className="nota text-texto-suave">
            {/* EQB20.3 · Prendida, el detalle ya lo dice todo; apagada, primero se avisa que solo hacen las tareas. */}
            {estado.activa ? T.detalle : `${particular ? T.desactivadaParticular : v(T.desactivada)} ${T.detalle}`}
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="nota text-texto">
          {error}
        </p>
      )}
    </section>
  )
}
