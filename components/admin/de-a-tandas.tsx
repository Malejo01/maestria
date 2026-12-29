'use client'

import { Children, useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'

/**
 * L42 (C551) · Una lista larga, de a `paso`: los elementos llegan dibujados desde el servidor y acá solo se decide cuántos se ven.
 * Al pedir más, el foco va al primero nuevo (cuando no queda nada, el botón desaparece).
 */
export function DeATandas({ paso, verMas, children }: { paso: number; verMas: string; children: React.ReactNode }) {
  const todos = Children.toArray(children)
  const [cuantos, setCuantos] = useState(paso)
  const lista = useRef<HTMLUListElement>(null)
  const primeroNuevo = useRef<number | null>(null)

  useEffect(() => {
    if (primeroNuevo.current === null) return
    const li = lista.current?.children[primeroNuevo.current] as HTMLElement | undefined
    primeroNuevo.current = null
    li?.focus()
  }, [cuantos])

  return (
    <div className="space-y-3">
      <ul ref={lista} role="list" className="space-y-3">
        {todos.slice(0, cuantos)}
      </ul>
      {todos.length > cuantos && (
        <Boton
          variante="secundario"
          onClick={() => {
            primeroNuevo.current = cuantos
            setCuantos(cuantos + paso)
          }}
        >
          {verMas}
        </Boton>
      )}
    </div>
  )
}
