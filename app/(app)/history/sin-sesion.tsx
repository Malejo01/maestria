'use client'

import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { CargaFallida } from '@/components/carga-fallida'
import { Boton } from '@/components/sistema/boton'
import { CargandoConNombre } from '@/components/sistema/cargando'
import { CARGANDO, ERRORES, MI_PROGRESO } from '@/lib/textos'

/**
 * EQD3.1 · next-auth dice «sin sesión» también cuando no pudo preguntar. Se le pregunta una vez al servidor, solo por este
 * camino: si no contesta es la red; si contesta que hay sesión, se relee; si no, es «Iniciá sesión».
 */
export function SinSesion() {
  const { update } = useSession()
  const [respuesta, setRespuesta] = useState<'mirando' | 'sin-red' | 'sin-sesion'>('mirando')

  // `releer`: solo al pedirlo o al volver la red. `update()` pone la sesión en «cargando», que desmonta esta pantalla; si
  // al llegar la llamara sola y la sesión no volviera, se repetiría sin fin.
  const mirar = useCallback(async (releer = true) => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const datos = (await res.json()) as { user?: unknown } | null
      if (!datos?.user) return setRespuesta('sin-sesion')
      // La sesión está en el servidor.
      setRespuesta('sin-red')
      if (releer) await update?.()
    } catch {
      setRespuesta('sin-red')
    }
  }, [update])

  // Una vez al llegar: `update` cambia de identidad con la sesión y no es motivo para volver a preguntar.
  const alLlegar = useEffectEvent(() => void mirar(false))
  useEffect(() => {
    let vigente = true
    queueMicrotask(() => {
      if (vigente) alLlegar()
    })
    return () => {
      vigente = false
    }
  }, [])

  useEffect(() => {
    if (respuesta !== 'sin-red') return
    const alVolver = () => void mirar()
    window.addEventListener('online', alVolver)
    return () => window.removeEventListener('online', alVolver)
  }, [respuesta, mirar])

  if (respuesta === 'mirando') return <CargandoConNombre etiqueta={CARGANDO.historial} className="py-24" />

  if (respuesta === 'sin-red') {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="titulo-l text-texto">{MI_PROGRESO.titulo}</h1>
        <div className="rounded-lg border border-borde bg-superficie-tarjeta">
          <CargaFallida delAlumno que={MI_PROGRESO.queCargamos} detalle={ERRORES.sinConexion} onReintentar={() => void mirar()} />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center py-24">
      <div className="flex max-w-md flex-col items-center gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-8 text-center">
        <h1 className="titulo-l text-texto">{MI_PROGRESO.sinSesion.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{MI_PROGRESO.sinSesion.detalle}</p>
        <Boton asChild ancho>
          <Link href="/sign-in">{MI_PROGRESO.sinSesion.boton}</Link>
        </Boton>
      </div>
    </div>
  )
}
