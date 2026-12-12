'use client'

import { useEffect, useState } from 'react'

/** Cuánto se espera antes de avisar que puede tardar: una carga corta no tiene que asustar con «medio minuto». */
export const ESPERA_ANTES_DEL_AVISO_LARGO_MS = 4000

/**
 * LS368 · `true` cuando la espera ya lleva más de `ms` (por defecto 4 s). Se reinicia solo cuando `activa` vuelve a ser `false`.
 * El mensaje largo («puede tardar hasta medio minuto») solo se muestra si esto es `true`; antes va el corto.
 */
export function useEsperaLarga(activa = true, ms = ESPERA_ANTES_DEL_AVISO_LARGO_MS): boolean {
  const [larga, setLarga] = useState(false)
  useEffect(() => {
    if (!activa) return
    const reloj = setTimeout(() => setLarga(true), ms)
    return () => {
      clearTimeout(reloj)
      setLarga(false)
    }
  }, [activa, ms])
  return activa && larga
}
