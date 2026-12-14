'use client'

import { useCallback, useState } from 'react'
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
 * La lectura de `/api/teacher/esta-semana`. Con `activo = false` no pide nada
 * (cuando otro componente ya la leyó y se la pasa): así «Esta semana» y el
 * inicio del docente comparten una sola consulta.
 */
export function useEstaSemana(refrescarCon: unknown, activo = true): LecturaDeLaSemana {
  const [datos, setDatos] = useState<Datos | null>(null)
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

  useCargaInicial(leer, { activo, repetirCon: refrescarCon })

  return { datos, fallo, leer }
}
