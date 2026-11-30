'use client'

import type { ReactNode } from 'react'

/**
 * Paso «Temario»: ordena las tres piezas. El orden cambia según el camino:
 *  - subiendo el programa de una materia pendiente (AE3): el archivo primero,
 *    después el plan oficial (si se pidió) y al final lo armado;
 *  - en el resto: lo armado, y abajo el plan oficial y los temas propios.
 * `planOficial` llega en `null` cuando no corresponde mostrarlo.
 */
export function PasoTemario({
  modoSubirPrograma,
  area,
  planOficial,
  propios,
  panel,
}: {
  modoSubirPrograma: boolean
  /** El área detectada al leer el programa (Ronda T · A3): informa, no frena. */
  area: ReactNode
  planOficial: ReactNode
  propios: ReactNode
  panel: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4">
      {area}
      {modoSubirPrograma ? (
        <>
          <div className="flex flex-col gap-3">
            {propios}
            {planOficial}
          </div>
          {panel}
        </>
      ) : (
        <>
          {panel}
          <div className="flex flex-col gap-3">
            {planOficial}
            {propios}
          </div>
        </>
      )}
    </div>
  )
}
