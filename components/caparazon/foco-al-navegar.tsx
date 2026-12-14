'use client'

import { Suspense, useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { instalarRescateDeFoco, recuperarFoco } from '@/lib/foco-al-navegar'

function Interno() {
  const pathname = usePathname()
  const busqueda = useSearchParams().toString()
  // LS505 · La pantalla en la que se montó: en desarrollo StrictMode corre el efecto dos veces y un simple «primera vez» lo cuenta mal.
  const anterior = useRef(`${pathname}?${busqueda}`)

  // LS444 · Una vez por pantalla montada: si lo que tenía el foco se quita (borrar un ítem), el foco no queda en <body>.
  useEffect(() => instalarRescateDeFoco(window), [])

  useEffect(() => {
    const actual = `${pathname}?${busqueda}`
    if (anterior.current === actual) return
    anterior.current = actual
    // Un cuadro después: que la pantalla nueva ya haya reemplazado a la anterior antes de mirar dónde quedó el foco.
    const cuadro = requestAnimationFrame(() => {
      recuperarFoco(document)
    })
    return () => cancelAnimationFrame(cuadro)
  }, [pathname, busqueda])

  return null
}

/**
 * LS403 · Después de cambiar de pantalla, si el foco se perdió (el enlace que se apretó ya no existe), lo lleva al contenido
 * (`#contenido`, con `tabIndex={-1}`). No hace nada en la primera carga ni cuando el foco sigue en un elemento que existe. No
 * dibuja nada. LS406 · Lo montan todos los layouts de sección; el `Suspense` es por `useSearchParams` (las pantallas estáticas
 * de la entrada lo piden).
 */
export function FocoAlNavegar() {
  return (
    <Suspense fallback={null}>
      <Interno />
    </Suspense>
  )
}
