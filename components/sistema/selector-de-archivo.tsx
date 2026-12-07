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
      <Etiqueta htmlFor={id}>{etiqueta}</Etiqueta>
      <div className="flex flex-wrap items-center gap-3">
        <input
          id={id}
          className="peer sr-only"
          type="file"
          accept={accept}
          disabled={disabled}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => onElegir(e.target.files?.[0] ?? null)}
        />
        <label
          htmlFor={id}
          className="cuerpo-s inline-flex min-h-11 cursor-pointer items-center rounded-md border border-borde-fuerte bg-superficie-tarjeta px-4 font-bold text-texto hover:border-texto peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accion peer-disabled:cursor-not-allowed peer-disabled:opacity-60"
        >
          {SUBIR_PROGRAMA.elegirArchivo}
        </label>
        <span className="nota min-w-0 break-all text-texto-suave">{archivo?.name ?? SUBIR_PROGRAMA.sinArchivo}</span>
      </div>
      {error && (
        <p id={`${id}-error`} className="cuerpo-s text-flojo" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
