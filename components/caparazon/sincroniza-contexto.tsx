'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Una vez por pestaña Y POR CUENTA: si el navegador bloquea la cookie, no se vuelve a pedir en cada navegación.
 * LS36: la marca llevaba sólo la pestaña; quien entraba con otra cuenta en la misma pestaña nunca recibía su cookie
 * y la barra le decía «Mis tareas» para siempre (con «Practicar» marcado en /autodidacta).
 */
export const CLAVE = 'maestria:ctx-alumno-pedido'
export const claveDe = (userId: string) => `${CLAVE}:${userId}`

/**
 * BJ3 · Al alumno con cuenta que todavía no tiene la cookie de contexto (o la tiene de otra cuenta) se la pide una
 * vez al servidor y refresca la barra. Sin la cookie la barra dice «Mis tareas», como siempre: esto sólo la corrige.
 */
export function SincronizaContexto({ userId }: { userId: string }) {
  const router = useRouter()
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(claveDe(userId))) return
      window.sessionStorage.setItem(claveDe(userId), '1')
    } catch {
      return
    }
    void fetch('/api/student/contexto', { method: 'POST' })
      .then((res) => (res.ok ? router.refresh() : undefined))
      .catch(() => undefined)
  }, [router, userId])
  return null
}
