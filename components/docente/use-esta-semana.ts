'use client'

import { useCallback, useRef, useState } from 'react'
import type { EstaSemana as Datos } from '@/lib/esta-semana-server'
import { pedirJson } from '@/lib/pedir-json'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

/** «Ver quién» (en «Para hoy») pide que se abra el detalle plegado de «Esta semana». */
export const EVENTO_VER_DETALLE_SEMANA = 'maestria:ver-detalle-semana'

export interface LecturaDeLaSemana {
  datos: Datos | null
  fallo: boolean
  leer: () => Promise<void>
}

/**
 * La lectura de `/api/teacher/esta-semana` (o la que trajo el servidor, `inicial`). Con `activo = false` no pide nada
 * (cuando otro componente ya la leyó y se la pasa): así «Esta semana» y el
 * inicio del docente comparten una sola consulta.
 */
export function useEstaSemana(refrescarCon: unknown, activo = true, inicial?: Datos | null): LecturaDeLaSemana {
  const [datos, setDatos] = useState<Datos | null>(inicial ?? null)
  // EQB7.1 · Con la lectura que ya llegó del servidor no se pide al montar. Se vuelve a pedir si cambia `refrescarCon`
  // (el docente creó o borró algo) o si se sale de «Hoy» y se vuelve: ahí sí puede estar vieja.
  const [usarInicial, setUsarInicial] = useState(Boolean(inicial))
  const refrescarAlMontar = useRef(refrescarCon)
  if (!activo && usarInicial) setUsarInicial(false)
  const [fallo, setFallo] = useState(false)

  const leer = useCallback(async (v?: Vigencia) => {
    const res = await pedirJson<Datos>('/api/teacher/esta-semana')
    if (!sigueVigente(v)) return
    if ('error' in res) setFallo(true)
    else {
      setFallo(false)
      setDatos(res.data)
    }
  }, [])

  useCargaInicial(leer, { activo: activo && !(usarInicial && Object.is(refrescarCon, refrescarAlMontar.current)), repetirCon: refrescarCon })

  return { datos, fallo, leer }
}
