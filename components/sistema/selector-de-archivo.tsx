'use client'

import { Etiqueta } from '@/components/sistema/campo'
import { SUBIR_PROGRAMA } from '@/lib/textos'

/**
 * El selector de archivo del sistema. El texto nativo del input sale en el idioma del navegador
 * («Choose File»): el input queda accesible pero fuera de la vista, y el botón es su label.
 * Muestra el nombre del archivo elegido y, pegado al campo, el aviso si no sirve (`role="alert"`).
 */
export function SelectorDeArchivo({
  id,
  etiqueta,
  accept,
  archivo,
  onElegir,
  error,
  disabled,
}: {
  id: string
  etiqueta: string
  accept: string
  archivo: File | null
  onElegir: (archivo: File | null) => void
  error?: string | null
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <Etiqueta id={`${id}-etiqueta`}>{etiqueta}</Etiqueta>
      <div className="flex flex-wrap items-center gap-3">
        {/* El input va dentro del botón (no hay un segundo <label for>): su nombre accesible es la etiqueta de arriba. */}
        <label className="cuerpo-s inline-flex min-h-11 cursor-pointer items-center rounded-md border border-borde-control bg-superficie-tarjeta px-4 font-bold text-texto hover:border-texto focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accion has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
          {SUBIR_PROGRAMA.elegirArchivo}
          <input
            id={id}
            className="sr-only"
            type="file"
            accept={accept}
            disabled={disabled}
            aria-labelledby={`${id}-etiqueta`}
            aria-describedby={error ? `${id}-nombre ${id}-error` : `${id}-nombre`}
            onChange={(e) => onElegir(e.target.files?.[0] ?? null)}
          />
        </label>
        <span id={`${id}-nombre`} className="nota min-w-0 break-all text-texto-suave">
          {archivo?.name ?? SUBIR_PROGRAMA.sinArchivo}
        </span>
      </div>
      {error && (
        <p id={`${id}-error`} className="cuerpo-s text-flojo" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
