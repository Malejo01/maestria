'use client'

import { useEffect } from 'react'

/**
 * L27 · Al llegar con `#id` desde otra pantalla, el esqueleto de `loading.tsx` recorta el scroll antes de que exista la sección,
 * y el navegador no vuelve a buscar el ancla cuando llega el contenido. Al montar, si el hash nombra esta sección, se la trae a la
 * vista (sin animación: es un salto que la docente pidió).
 */
export function IrAlAncla({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash !== `#${id}`) return
    document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }, [id])
  return null
}
