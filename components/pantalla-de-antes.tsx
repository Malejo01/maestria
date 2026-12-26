'use client'

import { useEffect, useRef } from 'react'
import { Boton } from '@/components/sistema/boton'
import { useAtras } from '@/hooks/use-atras-de-la-capa'
import { PANTALLA_DE_ANTES as T } from '@/lib/textos'

/**
 * EQC7.3 · El servidor dijo que en este aparato ahora está otra persona (409 `resultado_de_otra_cuenta`): acá no hay nada que
 * reintentar ni que entregar. Se va a Mis tareas con una carga completa, porque la lista de atrás es de la persona anterior.
 * No borra el borrador ni lo que quedó sin enviar: son de su dueño.
 */
export function PantallaDeAntes() {
  const irAMisTareas = () => window.location.replace('/aulas')
  useAtras(irAMisTareas)
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus({ preventScroll: true }), [])
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-4 px-4">
      <h1 ref={titulo} tabIndex={-1} className="titulo-l text-texto outline-none">
        {T.titulo}
      </h1>
      <p className="cuerpo text-texto-suave">{T.texto}</p>
      <Boton onClick={irAMisTareas} className="min-h-14 h-auto whitespace-normal text-base">
        {T.irAMisTareas}
      </Boton>
    </div>
  )
}
