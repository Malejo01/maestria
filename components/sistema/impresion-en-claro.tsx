'use client'

import { useEffect } from 'react'
import { instalarImpresionEnClaro } from '@/lib/impresion-en-claro'

/** LS376 · No dibuja nada: mientras está montado, imprimir pasa a modo claro (ver `lib/impresion-en-claro`). */
export function ImpresionEnClaro() {
  useEffect(() => instalarImpresionEnClaro(window), [])
  return null
}
