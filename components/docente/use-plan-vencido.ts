'use client'

import { useEffect, useState } from 'react'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { pedirJson } from '@/lib/pedir-json'
import { cuerpoDeBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import type { SinPlan } from '@/lib/plan-del-curso-server'

export interface PlanVencido {
  bloqueo: CuerpoDeBloqueo
  /** Las materias y grupos de cursos del instituto: en esos se puede seguir aunque el plan esté vencido. */
  sinPlan: SinPlan
}

/**
 * L52 (C624): con el plan vencido, lo que el servidor va a rechazar con 402 muestra el límite antes de empezar. Se lee al
 * activarse (el diálogo que se abre) y vale hasta la lectura siguiente. Si la lectura falla, null: decide el servidor, como antes.
 */
export function usePlanVencido(activo: boolean): PlanVencido | null {
  const [datos, setDatos] = useState<PlanDelPanel | null>(null)
  useEffect(() => {
    if (!activo) return
    let vigente = true
    void pedirJson<PlanDelPanel>('/api/teacher/plan').then((res) => {
      if (vigente) setDatos('data' in res ? res.data : null)
    })
    return () => {
      vigente = false
    }
  }, [activo])

  if (datos?.plan?.estado !== 'vencido') return null
  const bloqueo = cuerpoDeBloqueo(datos.plan, 'vencido')
  // Los precios y los links solo los conoce el servidor: van en `renovar`.
  if (datos.renovar) bloqueo.plan.siguiente = datos.renovar
  return { bloqueo, sinPlan: datos.sinPlan ?? { materias: [], grupos: [] } }
}
