'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const CADA_MS = 10_000
const VECES = 6

/**
 * L52 (C628d) · Con el pago en proceso, /precios/gracias se vuelve a consultar sola: cada 10 s, 6 veces como mucho. Cuando el
 * estado cambia, la página deja de montar esto y se corta. No dibuja nada.
 */
export function RevisarPendiente() {
  const router = useRouter()
  useEffect(() => {
    let hechas = 0
    const reloj = setInterval(() => {
      router.refresh()
      hechas += 1
      if (hechas >= VECES) clearInterval(reloj)
    }, CADA_MS)
    return () => clearInterval(reloj)
  }, [router])
  return null
}
