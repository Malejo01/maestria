'use client'

import { Printer } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { INFORME_FAMILIA } from '@/lib/textos'

/** AO6 · «Descargar en PDF / Imprimir»: la hoja de impresión del navegador. No sale en el papel. */
export function ImprimirInforme() {
  return (
    <div className="space-y-1 print:hidden">
      <Boton variante="secundario" onClick={() => window.print()}>
        <Printer className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {INFORME_FAMILIA.pagina.imprimir}
      </Boton>
      <p className="nota text-texto-suave">{INFORME_FAMILIA.pagina.ayudaImprimir}</p>
    </div>
  )
}
