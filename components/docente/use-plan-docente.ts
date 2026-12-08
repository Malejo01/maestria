'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { OpcionDePago, ResumenDelPlan } from '@/lib/planes'
import { pedirJson } from '@/lib/pedir-json'

/** AT6b · Se agregó, quitó o sumó un alumno: el plan (y su contador) se vuelve a leer sin recargar la página. */
export const EVENTO_PLAN_CAMBIO = 'maestria:plan-cambio'

export function avisarCambioDelPlan(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_PLAN_CAMBIO))
}

export interface PlanDelPanel {
  plan: ResumenDelPlan
  /** Lo que se le ofrece para renovar o subir de nivel, si hay precios cargados. */
  renovar: OpcionDePago | null
}

/**
 * El plan del docente para el panel (GET /api/teacher/plan). Si la lectura
 * falla, `datos` queda en null y nada del plan se muestra: el panel no se
 * cierra por esto.
 */
export function usePlanDocente(refrescarCon?: unknown, inicial?: PlanDelPanel | null) {
  const [datos, setDatos] = useState<PlanDelPanel | null>(inicial ?? null)
  const [vuelta, setVuelta] = useState(0)
  // Falso hasta que la PRIMERA lectura terminó (bien o mal): sin esto no se distingue «cargando» de «sin plan».
  const [cargado, setCargado] = useState(Boolean(inicial))
  // AQ1: si la página trajo el plan desde el servidor, la primera lectura del navegador sobra.
  const primeraConInicial = useRef(Boolean(inicial))

  useEffect(() => {
    if (primeraConInicial.current) {
      primeraConInicial.current = false
      return
    }
    let vigente = true
    void pedirJson<PlanDelPanel>('/api/teacher/plan').then((res) => {
      if (!vigente) return
      setDatos('data' in res ? res.data : null)
      setCargado(true)
    })
    return () => {
      vigente = false
    }
  }, [refrescarCon, vuelta])

  const recargar = useCallback(() => setVuelta((n) => n + 1), [])

  useEffect(() => {
    window.addEventListener(EVENTO_PLAN_CAMBIO, recargar)
    return () => window.removeEventListener(EVENTO_PLAN_CAMBIO, recargar)
  }, [recargar])

  return { datos, recargar, cargado }
}
