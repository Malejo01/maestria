'use client'

import type { ReactNode } from 'react'
import type { VistaTemario } from '@/lib/wizard-temario'

/**
 * Paso «Temario»: ordena las piezas. El orden cambia según el camino:
 *  - la pregunta del archivo (AS4): sola, con «Agregar temas personalizados» abajo;
 *  - el archivo (AS4): el lector primero, después lo armado;
 *  - el plan oficial (AS4): el plan primero, después lo armado;
 *  - subiendo el programa de una materia pendiente (AE3): el archivo primero,
 *    después el plan oficial (si se pidió) y al final lo armado;
 *  - en el resto: lo armado, y abajo el plan oficial y los temas propios.
 * `planOficial` llega en `null` cuando no corresponde mostrarlo.
 */
export function PasoTemario({
  vista = 'armado',
  modoSubirPrograma,
  area,
  pregunta,
  archivo,
  planOficial,
  propios,
  panel,
  hayUnidades = false,
}: {
  vista?: VistaTemario
  modoSubirPrograma: boolean
  /** El área detectada al leer el programa (Ronda T · A3): informa, no frena. */
  area: ReactNode
  pregunta?: ReactNode
  archivo?: ReactNode
  planOficial: ReactNode
  propios: ReactNode
  panel: ReactNode
  /** En la pregunta y los caminos nuevos, el panel sólo aparece cuando ya hay algo armado. */
  hayUnidades?: boolean
}) {
  if (vista === 'pregunta') {
    return (
      <div className="flex flex-col gap-4">
        {area}
        {pregunta}
        {hayUnidades && panel}
        {propios}
      </div>
    )
  }

  if (vista === 'archivo') {
    return (
      <div className="flex flex-col gap-4">
        {area}
        {archivo}
        {hayUnidades && panel}
        {propios}
      </div>
    )
  }

  if (vista === 'plan') {
    return (
      <div className="flex flex-col gap-4">
        {area}
        {planOficial}
        {hayUnidades && panel}
        {propios}
      </div>
    )
  }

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
