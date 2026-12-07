'use client'

import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DialogoCambiarDeVista, textosDelCambio } from '@/components/cuenta/dialogo-cambiar-de-vista'
import type { UserRole } from '@/lib/types'

/** El botón de «Mi cuenta» que abre la confirmación del cambio real de rol. */
export function CambiarDeVista({ rol }: { rol: UserRole }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <Boton variante="secundario" onClick={() => setAbierto(true)} data-cuenta-cambiar-rol="">
        <ArrowLeftRight aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {textosDelCambio(rol).item}
      </Boton>
      <DialogoCambiarDeVista rol={rol} abierto={abierto} alCambiar={setAbierto} />
    </>
  )
}
