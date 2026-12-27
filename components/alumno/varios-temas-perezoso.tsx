'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react'
import { CargaFallida } from '@/components/carga-fallida'
import { Anuncio } from '@/components/sistema/anuncio'
import { Cargando } from '@/components/sistema/cargando'
import { importarVariosTemas } from '@/components/alumno/cargar-varios-temas'
import { crearCarga } from '@/lib/carga-perezosa'
import { CARGA_FALLIDA, CARGANDO, PIEZA_QUE_NO_LLEGO } from '@/lib/textos'

/**
 * EQC14.1 · «Elegir varios temas» (`SubjectContent`, con lo que arrastra) se baja al tocarlo: «Mis tareas» se abre
 * muchas veces sin usarlo. Con la página quieta se adelanta, salvo con el ahorro de datos activado.
 */
type Props = ComponentProps<typeof import('@/components/subject-content').SubjectContent>

const carga = crearCarga(importarVariosTemas)

/** Para los tests. */
export const olvidarVariosTemas = carga.olvidar

/** Adelanta el código cuando `listo` (la pantalla ya tiene sus datos) y el navegador está quieto. */
export function useAdelantarVariosTemas(listo: boolean) {
  useEffect(() => {
    const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!listo || conexion?.saveData) return
    // Si falla no pasa nada: se vuelve a pedir al tocar el botón.
    const adelantar = () => void carga.pedir().catch(() => {})
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(adelantar)
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(adelantar, 2000)
    return () => window.clearTimeout(id)
  }, [listo])
}

export function VariosTemas(props: Props) {
  const modulo = useSyncExternalStore(carga.suscribir, carga.leer, () => null)
  const [fallo, setFallo] = useState(false)
  // La región viva nace vacía y el texto llega después: así se anuncia.
  const [anuncio, setAnuncio] = useState('')
  const caja = useRef<HTMLDivElement>(null)

  const pedir = useCallback(() => {
    carga.pedir().then(
      () => setAnuncio(''),
      () => {
        setFallo(true)
        setAnuncio(CARGA_FALLIDA.titulo(PIEZA_QUE_NO_LLEGO.temas))
      },
    )
  }, [])

  useEffect(() => {
    if (carga.leer()) return
    // La región viva tiene que estar antes que su texto: se escribe en la vuelta siguiente.
    void Promise.resolve().then(() => {
      setAnuncio(CARGANDO.practica)
      pedir()
    })
  }, [pedir])

  function reintentar() {
    // El botón se va: el foco queda en la caja, que no cambia.
    caja.current?.focus()
    setFallo(false)
    setAnuncio(CARGANDO.practica)
    pedir()
  }

  const Contenido = modulo?.SubjectContent
  return (
    <div ref={caja} tabIndex={-1}>
      <Anuncio texto={anuncio} />
      {Contenido ? (
        <Contenido {...props} />
      ) : (
        // El alto queda reservado mientras llega.
        <div className="flex min-h-80 flex-col items-center justify-center" data-varios-temas-espera="">
          {fallo ? (
            <CargaFallida que={PIEZA_QUE_NO_LLEGO.temas} onReintentar={reintentar} compacta />
          ) : (
            <p aria-hidden="true" className="cuerpo-s flex items-center gap-2 text-texto-suave">
              <Cargando className="size-5" /> {CARGANDO.practica}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
