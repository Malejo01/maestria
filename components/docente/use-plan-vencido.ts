'use client'

import { useEffect, useState } from 'react'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { olvidarLectura, pedirJson } from '@/lib/pedir-json'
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

  return limiteDe(datos)
}

/** Si el plan no contesta en este tiempo, se dibuja igual: decide el servidor. */
const ESPERA_DEL_PLAN_MS = 4000

/**
 * L53 · Para «Crear materia»: `llegado` es falso hasta saber el plan, así el paso 1 no se ve para cambiarse después por el límite.
 * En cada apertura se lee de nuevo: después de pagar no vale lo guardado.
 */
export function usePlanParaCrear(activo: boolean): { llegado: boolean; vencido: PlanVencido | null } {
  const [lectura, setLectura] = useState<{ datos: PlanDelPanel | null } | null>(null)
  const [antes, setAntes] = useState(activo)
  // Se olvida al abrir y no al cerrar: el límite tiene que seguir montado para cerrarse y devolver el foco.
  if (antes !== activo) {
    setAntes(activo)
    if (activo) setLectura(null)
  }
  useEffect(() => {
    if (!activo) return
    let vigente = true
    // Lo primero que llega queda: un límite tardío no le saca el formulario a quien ya lo está llenando.
    const quedarse = (datos: PlanDelPanel | null) => {
      if (vigente) setLectura((ya) => ya ?? { datos })
    }
    const espera = setTimeout(() => quedarse(null), ESPERA_DEL_PLAN_MS)
    olvidarLectura('/api/teacher/plan')
    void pedirJson<PlanDelPanel>('/api/teacher/plan').then((res) => quedarse('data' in res ? res.data : null))
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [activo])
  return { llegado: lectura !== null, vencido: limiteDe(lectura?.datos ?? null) }
}

function limiteDe(datos: PlanDelPanel | null): PlanVencido | null {
  if (datos?.plan?.estado !== 'vencido') return null
  const bloqueo = cuerpoDeBloqueo(datos.plan, 'vencido')
  // Los precios y los links solo los conoce el servidor: van en `renovar`.
  if (datos.renovar) bloqueo.plan.siguiente = datos.renovar
  return { bloqueo, sinPlan: datos.sinPlan ?? { materias: [], grupos: [] } }
}
