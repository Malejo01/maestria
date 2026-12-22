'use client'

import { useEffect } from 'react'
import { reaplicarTemaGuardado } from '@/lib/tema'

/** DE7 · No dibuja nada: al montar, si el tema guardado es oscuro y <html> quedó en claro, lo vuelve a poner (ver `lib/tema`). */
export function TemaGuardado() {
  useEffect(() => reaplicarTemaGuardado(window), [])
  return null
}
