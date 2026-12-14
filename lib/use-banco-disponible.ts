'use client'

import { useEffect, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'

/**
 * AP3 · La válvula del lado del navegador: «Guardar en mi banco» sólo aparece
 * si el servidor dice que la migración 061 está. Se pregunta una vez por carga
 * de la página; ante cualquier error, no aparece (el banco sigue como antes).
 */
let consulta: Promise<boolean> | null = null

/**
 * LS81: sólo se guarda una respuesta buena del servidor (true o false). Si el pedido falla (500, sin red, sesión vencida)
 * no queda nada guardado: el próximo montaje vuelve a pedir, en vez de leer «no hay banco» hasta recargar la pestaña.
 * Esa vez igual devuelve false (ante un error, el botón no aparece).
 */
export function bancoDisponible(): Promise<boolean> {
  if (consulta) return consulta
  const esta: Promise<boolean> = pedirJson<{ disponible?: unknown }>('/api/teacher/banco/guardadas').then((res) => {
    if ('error' in res) {
      if (consulta === esta) consulta = null
      return false
    }
    return res.data?.disponible === true
  })
  consulta = esta
  return esta
}

/** Para los tests. */
export function olvidarBancoDisponible(): void {
  consulta = null
}

export function useBancoDisponible(): boolean {
  const [si, setSi] = useState(false)
  useEffect(() => {
    let vigente = true
    void bancoDisponible().then((d) => vigente && setSi(d))
    return () => {
      vigente = false
    }
  }, [])
  return si
}
