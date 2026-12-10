'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Una vez por pestaña: si el navegador bloquea la cookie, no se vuelve a pedir en cada navegación. */
const CLAVE = 'maestria:ctx-alumno-pedido'

/**
 * BJ3 · Al alumno con cuenta que todavía no tiene la cookie de contexto (o la tiene de otra cuenta) se la pide una
 * vez al servidor y refresca la barra. Sin la cookie la barra dice «Mis tareas», como siempre: esto sólo la corrige.
 */
export function SincronizaContexto() {
  const router = useRouter()
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(CLAVE)) return
      window.sessionStorage.setItem(CLAVE, '1')
    } catch {
      return
    }
    void fetch('/api/student/contexto', { method: 'POST' })
      .then((res) => (res.ok ? router.refresh() : undefined))
      .catch(() => undefined)
  }, [router])
  return null
}
