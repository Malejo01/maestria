'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { recuperarFoco } from '@/lib/foco-al-navegar'

/**
 * LS403 · Después de cambiar de pantalla, si el foco se perdió (el enlace que se apretó ya no existe), lo lleva al contenido.
 * No hace nada en la primera carga ni cuando el foco sigue en un elemento que existe. No dibuja nada.
 */
export function FocoAlNavegar() {
  const pathname = usePathname()
  const busqueda = useSearchParams().toString()
  const primera = useRef(true)

  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    // Un cuadro después: que la pantalla nueva ya haya reemplazado a la anterior antes de mirar dónde quedó el foco.
    const cuadro = requestAnimationFrame(() => {
      recuperarFoco(document)
    })
    return () => cancelAnimationFrame(cuadro)
  }, [pathname, busqueda])

  return null
}
