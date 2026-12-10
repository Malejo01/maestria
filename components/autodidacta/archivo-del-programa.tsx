'use client'

import { ACEPTA_PROGRAMA, avisoDePesoDelPrograma } from '@/lib/lectura-programa'

/**
 * BK1: el selector de archivo del programa de una materia («Me preparo solo»).
 * Acepta PDF, Word o una foto, y avisa el tope de 5 MB antes de subir: un
 * archivo que pasa el tope no se entrega a quien lo lee.
 */
export function ArchivoDelPrograma({
  onElegido,
  onAviso,
}: {
  onElegido: (archivo: File) => void
  /** Recibe el aviso de peso (el archivo no se sube). */
  onAviso: (mensaje: string) => void
}) {
  return (
    <input
      type="file"
      accept={ACEPTA_PROGRAMA}
      className="cuerpo-s block w-full text-texto"
      onChange={(e) => {
        const archivo = e.target.files?.[0]
        if (!archivo) return
        const aviso = avisoDePesoDelPrograma(archivo.size)
        if (aviso) {
          onAviso(aviso)
          e.target.value = ''
          return
        }
        onElegido(archivo)
      }}
    />
  )
}
