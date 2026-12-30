'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { hayAvisoDelInstituto, olvidarElAvisoDelInstituto } from '@/lib/aviso-del-instituto'
import { INSTITUTOS_LANDING as T } from '@/lib/textos'

const sinSuscripcion = () => () => {}

/** ux68 (L62) · En «Hoy», una sola vez, para quien llegó desde /institutos. */
export function AvisoDelInstituto() {
  const montado = useSyncExternalStore(sinSuscripcion, () => true, () => false)
  // Se lee una vez al montar: borrar la marca no saca la línea de la pantalla que se está mirando.
  const [pendiente] = useState(hayAvisoDelInstituto)
  useEffect(() => {
    if (pendiente) olvidarElAvisoDelInstituto()
  }, [pendiente])
  if (!montado || !pendiente) return null
  return (
    <p data-aviso-del-instituto className="cuerpo-s rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3 text-texto">
      {T.loActivamosNosotros}
    </p>
  )
}
