'use client'

import { useEffect, useState } from 'react'
import { TRASPASO_DE_INVITADO as T } from '@/lib/textos'

/** Marca que `TraspasoDelPortal` deja en `sessionStorage` justo antes de releer la página: guarda el slug del portal y se lee una sola vez. */
export const MARCA_DE_RECUPERADO = 'maestria:traspaso-recuperado'
/** Evento de `window` que `TraspasoDelPortal` dispara al dejar la marca: si la portada no se remonta con el refresco, igual la lee. */
export const EVENTO_RECUPERADO = 'maestria:recuperado'

/** Lee y borra la marca. Muestra la línea solo si la marca es de este portal (la de otro se borra igual). */
function leerMarca(slug: string, mostrar: (v: boolean) => void) {
  try {
    const marca = window.sessionStorage.getItem(MARCA_DE_RECUPERADO)
    if (marca === null) return
    window.sessionStorage.removeItem(MARCA_DE_RECUPERADO)
    if (marca === slug) mostrar(true)
  } catch {
    // sin sessionStorage (navegación privada estricta): la línea simplemente no sale
  }
}

/**
 * CX6 (P1-1) · La confirmación «Progreso recuperado» de la portada de un instituto. La portada la monta siempre para una cuenta: tras el
 * refresco del traspaso la cookie ya no está y `TraspasoDelPortal` se desmonta, así que la línea vive acá y llega por la marca.
 * Se lee al montar y también cuando llega el evento (por si la portada no se remonta); se borra al leer. Sin marca, la región queda vacía.
 */
export function RecuperadoDelPortal({ slug }: { slug: string }) {
  const [recuperado, setRecuperado] = useState(false)

  useEffect(() => {
    leerMarca(slug, setRecuperado)
    const alLlegar = () => leerMarca(slug, setRecuperado)
    window.addEventListener(EVENTO_RECUPERADO, alLlegar)
    return () => window.removeEventListener(EVENTO_RECUPERADO, alLlegar)
  }, [slug])

  return (
    <div role="status" className="empty:sr-only" data-recuperado-del-portal>
      {recuperado && (
        <div className="rounded-lg border border-borde bg-superficie-suave p-3">
          <p className="cuerpo-s font-semibold text-texto">{T.titulo}</p>
          <p className="cuerpo-s text-texto">{T.detalle}</p>
        </div>
      )}
    </div>
  )
}
