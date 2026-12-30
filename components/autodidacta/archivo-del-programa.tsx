'use client'

import { useId, useState } from 'react'
import { ACEPTA_PROGRAMA, avisoDePesoDelPrograma } from '@/lib/lectura-programa'
import { AUTODIDACTA as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * BK1: el selector de archivo del programa de una materia («Me preparo solo»).
 * Acepta PDF, Word o una foto, y avisa el tope de 5 MB antes de subir: un
 * archivo que pasa el tope no se entrega a quien lo lee.
 *
 * LS34: el selector nativo del navegador sale en inglés («Choose File / No file chosen»): el input va
 * oculto y una etiqueta hace de botón, con el nombre del archivo (o «Todavía no elegiste ningún archivo») al lado.
 */
export function ArchivoDelPrograma({
  onElegido,
  onAviso,
  describedBy,
  deshabilitado = false,
  principal = false,
}: {
  onElegido: (archivo: File) => void
  /** Recibe el aviso de peso (el archivo no se sube). */
  onAviso: (mensaje: string) => void
  /** El id del rótulo que describe al campo (el título «Programa de la materia…»). */
  describedBy?: string
  /** Mientras se lee o se crea la materia, no se puede cambiar el archivo. */
  deshabilitado?: boolean
  /** L63-3: es el próximo paso de la pantalla; se dibuja como el botón principal. */
  principal?: boolean
}) {
  const id = useId()
  const [nombre, setNombre] = useState<string | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        id={id}
        type="file"
        accept={ACEPTA_PROGRAMA}
        disabled={deshabilitado}
        aria-describedby={[describedBy, `${id}-nombre`].filter(Boolean).join(' ')}
        className="peer sr-only"
        onChange={(e) => {
          const archivo = e.target.files?.[0]
          if (!archivo) return
          const aviso = avisoDePesoDelPrograma(archivo.size)
          if (aviso) {
            onAviso(aviso)
            e.target.value = ''
            setNombre(null)
            return
          }
          setNombre(archivo.name)
          onElegido(archivo)
        }}
      />
      <label
        htmlFor={id}
        className={cn(
          'cuerpo-s inline-flex min-h-11 cursor-pointer items-center rounded-md border px-3 font-bold peer-focus-visible:ring-2 peer-focus-visible:ring-foco peer-disabled:pointer-events-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
          principal ? 'border-accion bg-accion text-texto-sobre-accion hover:bg-accion-hover' : 'border-borde-control bg-superficie-tarjeta text-texto hover:border-texto',
        )}
      >
        {T.elegirPrograma}
      </label>
      <span id={`${id}-nombre`} aria-live="polite" className="nota min-w-0 break-words text-texto-suave">
        {nombre ?? T.sinArchivo}
      </span>
    </div>
  )
}
