'use client'

import { Printer } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { INFORME_DEL_PILOTO as T } from '@/lib/textos'

/** COM7 · «Imprimir o guardar en PDF»: la ventana de impresión del navegador. No sale en el papel. */
export function ImprimirElInforme() {
  return (
    <div className="space-y-1 print:hidden" data-imprimir-informe>
      <Boton variante="secundario" onClick={() => window.print()}>
        <Printer className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {T.imprimir}
      </Boton>
      <p className="nota text-texto-suave">{T.ayudaImprimir}</p>
    </div>
  )
}
