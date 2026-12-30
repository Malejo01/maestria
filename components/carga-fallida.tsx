'use client'

import { useEffect } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { CARGA_FALLIDA as T, ERRORES } from '@/lib/textos'

/**
 * Estado de error de una carga de datos.
 *
 * Existe como componente compartido y no como bloques repetidos porque el punto
 * es que todos los estados de error se vean IGUAL de distintos al estado vacío.
 * Mientras "falló la consulta" y "no hay datos cargados" compartieron el mismo
 * cartel gris, una caída de `/api/curriculum/topics` se leyó durante nueve días
 * como "todavía no cargamos el temario".
 *
 * El detalle técnico se muestra en pantalla a propósito: es lo que el alumno
 * puede copiar y mandar, y es lo que convierte un reporte de "no anda" en uno
 * accionable.
 */
export function CargaFallida({
  que,
  detalle,
  onReintentar,
  compacta = false,
  delAlumno = false,
  aSalvo = T.sinDetalle,
  titular = false,
}: {
  que: string
  /** Detalle técnico. Sin él, el bloque dice solo que los datos están a salvo (un único mensaje). */
  detalle?: string
  onReintentar: () => void
  /** EQB12.3 · Dentro de un diálogo o una tarjeta, sin el aire de una pantalla entera. */
  compacta?: boolean
  /** EQD3.3 · La lee un alumno: sin el texto del error; solo se dice si fue la conexión. */
  delAlumno?: boolean
  /** C563 · Sin `detalle`, la línea que dice qué está a salvo. */
  aSalvo?: string
  /** EQJ3 · Ocupa la pantalla entera: es su título (`h1`). */
  titular?: boolean
}) {
  const Titulo = titular ? 'h1' : 'p'
  useEffect(() => {
    if (delAlumno && detalle && detalle !== ERRORES.sinConexion) console.error('[carga-fallida]', detalle)
  }, [delAlumno, detalle])
  return (
    <div className={`space-y-3 text-center ${compacta ? 'py-4' : 'py-12'}`}>
      <AlertTriangle className="mx-auto size-6 text-flojo" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      <Titulo className="cuerpo-s font-semibold text-texto">{T.titulo(que)}</Titulo>
      {delAlumno ? (
        <p className="nota mx-auto max-w-sm text-texto-suave">{detalle === ERRORES.sinConexion ? detalle : T.delAlumno}</p>
      ) : detalle ? (
        <>
          <p className="nota mx-auto max-w-sm text-texto-suave">{T.detalle}</p>
          <p className="nota break-words px-4 text-texto-suave">{detalle}</p>
        </>
      ) : (
        <p className="nota mx-auto max-w-sm text-texto-suave">{aSalvo}</p>
      )}
      <Boton variante="secundario" onClick={onReintentar}>
        {T.reintentar}
      </Boton>
    </div>
  )
}
