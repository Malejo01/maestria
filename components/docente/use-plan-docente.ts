'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { OpcionDePago, ResumenDelPlan } from '@/lib/planes'
import { olvidarLectura, pedirJson, sembrarLectura } from '@/lib/pedir-json'

/** AT6b · Se agregó, quitó o sumó un alumno: el plan (y su contador) se vuelve a leer sin recargar la página. */
export const EVENTO_PLAN_CAMBIO = 'maestria:plan-cambio'

const URL_DEL_PLAN = '/api/teacher/plan'

export function avisarCambioDelPlan(): void {
  // LS7: el plan se guarda unos segundos para que las partes de la pantalla no lo pidan una por una; acá cambió.
  olvidarLectura(URL_DEL_PLAN)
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
  // LS7: el plan que ya trajo la página lo reciben también las otras partes (el avatar, «Mis tareas»…), sin pedirlo otra vez.
  // Se guarda en estado y no en un ref: leer un ref al renderizar no es válido, y esto sí es parte del render (se siembra una vez por plan nuevo).
  const [sembrado, setSembrado] = useState<PlanDelPanel | null>(null)
  if (inicial && sembrado !== inicial) {
    setSembrado(inicial)
    sembrarLectura(URL_DEL_PLAN, inicial)
  }
  const ultimoRefresco = useRef(refrescarCon)
  // EQB12.2: mientras lo único que hay es lo que trajo el servidor, que `refrescarCon` pase de «todavía no sé» a su primer valor no pide el plan:
  // antes lo pedía igual y, si el guardado ya había vencido (cargas lentas), era un segundo GET por carga. Una relectura a mano o un cambio real lo vuelven a pedir.
  const soloLoDelServidor = useRef(Boolean(inicial))

  useEffect(() => {
    if (primeraConInicial.current) {
      primeraConInicial.current = false
      return
    }
    let vigente = true
    // LS7: si lo que cambió es `refrescarCon`, el plan puede haber cambiado: se pide de nuevo, no del guardado.
    // Que `refrescarCon` pase de «todavía no sé» (undefined) a su primer valor no es un cambio: es que terminó de leerse la lista.
    if (ultimoRefresco.current !== refrescarCon) {
      const eraElArranque = ultimoRefresco.current === undefined
      if (!eraElArranque) olvidarLectura(URL_DEL_PLAN)
      ultimoRefresco.current = refrescarCon
      if (eraElArranque && soloLoDelServidor.current) return
    }
    soloLoDelServidor.current = false
    void pedirJson<PlanDelPanel>(URL_DEL_PLAN).then((res) => {
      if (!vigente) return
      setDatos('data' in res ? res.data : null)
      setCargado(true)
    })
    return () => {
      vigente = false
    }
  }, [refrescarCon, vuelta])

  // El evento ya vació lo guardado (avisarCambioDelPlan): cada instancia sólo vuelve a leer, y el primer pedido lo comparten.
  const releer = useCallback(() => {
    soloLoDelServidor.current = false
    setVuelta((n) => n + 1)
  }, [])
  const recargar = useCallback(() => {
    olvidarLectura(URL_DEL_PLAN)
    releer()
  }, [releer])

  useEffect(() => {
    window.addEventListener(EVENTO_PLAN_CAMBIO, releer)
    return () => window.removeEventListener(EVENTO_PLAN_CAMBIO, releer)
  }, [releer])

  return { datos, recargar, cargado }
}
