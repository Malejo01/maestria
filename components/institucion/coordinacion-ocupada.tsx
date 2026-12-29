'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { INSTITUCION as T, NO_ENCONTRADA } from '@/lib/textos'

/** L57 (C681) · Se abrió un link de coordinación y el instituto ya tiene una: se dice al llegar, sin «Sumarme». */
export function CoordinacionOcupada() {
  const mensaje = useRef<HTMLDivElement>(null)
  useEffect(() => mensaje.current?.focus(), [])
  return (
    <div ref={mensaje} tabIndex={-1} className="outline-none">
      <EstadoVacio
        nivel="h1"
        titulo={T.unirse.coordinacion.yaTiene}
        accion={<Boton variante="secundario" asChild><Link href="/">{NO_ENCONTRADA.irAlInicio}</Link></Boton>}
      />
    </div>
  )
}
