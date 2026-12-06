'use client'

import { useEffect, useState } from 'react'

/**
 * AP3 · La válvula del lado del navegador: «Guardar en mi banco» sólo aparece
 * si el servidor dice que la migración 061 está. Se pregunta una vez por carga
 * de la página; ante cualquier error, no aparece (el banco sigue como antes).
 */
let consulta: Promise<boolean> | null = null

export function bancoDisponible(): Promise<boolean> {
  if (!consulta) {
    consulta = (async () => {
      try {
        const r = await fetch('/api/teacher/banco/guardadas')
        if (!r || !r.ok) return false
        const d = (await r.json()) as { disponible?: unknown }
        return d.disponible === true
      } catch {
        return false
      }
    })()
  }
  return consulta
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
