'use client'

import { useId } from 'react'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import type { Columna, Direccion, EstadoDePlanilla } from '@/lib/planilla-grupo'

/** EQD6.1 · Lo que comparten las dos planillas del curso cuando, por debajo de `xl`, cada fila es una tarjeta. */
const T = PAGINA_DEL_GRUPO.tareas.planilla

/** EQB2.2 · Por debajo de `xl` cada celda es una línea de la tarjeta: «etiqueta  valor». */
export const CELDA_DE_TARJETA = 'not-print:max-xl:col-span-2 not-print:max-xl:grid not-print:max-xl:grid-cols-subgrid not-print:max-xl:border-b-0 not-print:max-xl:px-0 not-print:max-xl:py-1'
/**
 * En A4 vertical: sin ancho mínimo ni columnas fijas. Los datos parten en cualquier letra para que no se pierda lo de la
 * derecha; los encabezados, solo entre palabras.
 */
export const TABLA_EN_PAPEL = 'print:min-w-0 print:[&_*]:whitespace-normal print:[&_tbody_*]:[overflow-wrap:anywhere] print:[&_thead_*]:tracking-normal print:[&_th]:static print:[&_th]:px-1 print:[&_td]:px-1'

/** El rótulo de cada dato en la tarjeta: texto real (lo leen los lectores de pantalla); desde `xl` lo dice el encabezado. */
export function Rotulo({ children }: { children: string }) {
  return <span className="nota text-texto-suave xl:hidden print:hidden">{children}</span>
}

/** EQB2.2b · Por debajo de `xl` el encabezado no está: el orden se elige acá, con los mismos criterios. */
export function OrdenEnTarjetas({ estado, onCambiar, criterios }: { estado: EstadoDePlanilla; onCambiar: (e: EstadoDePlanilla) => void; criterios: { columna: Columna; etiqueta: string }[] }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1 xl:hidden print:hidden">
      <label htmlFor={id} className="nota font-semibold text-texto-suave">
        {T.ordenarPor}
      </label>
      <select
        id={id}
        value={`${estado.orden}|${estado.dir}`}
        onChange={(e) => {
          const [orden, dir] = e.target.value.split('|') as [Columna, Direccion]
          onCambiar({ ...estado, orden, dir })
        }}
        className="cuerpo-s h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto"
      >
        {criterios.flatMap(({ columna, etiqueta }) =>
          (['asc', 'desc'] as const).map((dir) => (
            <option key={`${columna}|${dir}`} value={`${columna}|${dir}`}>
              {T.ordenOpcion(etiqueta, dir)}
            </option>
          )),
        )}
      </select>
    </div>
  )
}
