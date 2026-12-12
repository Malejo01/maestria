'use client'

import type { ReactNode } from 'react'
import { Desplazable } from '@/components/sistema/desplazable'
import { cn } from '@/lib/utils'

/**
 * LS460 · Toda `<table>` de la aplicación va acá adentro (lo exige `tests/tablas-anchas.test.ts`). En un celular de 390 px
 * una tabla ancha no ensancha la página: se desplaza dentro de su propio contenedor, que
 *
 *  - es una región con nombre (`role="region"` + `aria-label`, por eso `etiqueta` es obligatoria), alcanzable con el teclado
 *    (`tabIndex={0}`) y con el foco visible (anillo `foco` del sistema);
 *  - avisa con una flecha que hay más a la derecha mientras haya (la de `Desplazable`; el sistema no usa degradés);
 *  - con `primeraFija`, deja la primera columna (quién es la fila: el alumno, el docente) pegada a la izquierda, con el fondo
 *    de la tarjeta para que lo que pasa por abajo no se lea a través.
 *
 * Las planillas que además fijan el encabezado arriba (`CLASES_DE_TABLA`) pasan su propio contenedor por `className` y ya
 * traen su columna fija: no usan `primeraFija`.
 */
export function TablaConScroll({
  etiqueta,
  primeraFija = false,
  className,
  children,
}: {
  /** El nombre de la tabla, como lo diría un lector de pantalla. */
  etiqueta: string
  primeraFija?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <Desplazable
      etiqueta={etiqueta}
      className={cn(
        primeraFija &&
          '[&_tr>:first-child]:sticky [&_tr>:first-child]:left-0 [&_tr>:first-child]:z-[1] [&_tr>:first-child]:bg-superficie-tarjeta',
        className,
      )}
    >
      {children}
    </Desplazable>
  )
}
