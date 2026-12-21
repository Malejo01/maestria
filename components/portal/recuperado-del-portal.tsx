'use client'

import { useEffect, useState } from 'react'
import { TRASPASO_DE_INVITADO as T } from '@/lib/textos'

/** Marca que `TraspasoDelPortal` deja en `sessionStorage` justo antes de releer la página: el refresco la lee una sola vez. */
export const MARCA_DE_RECUPERADO = 'maestria:traspaso-recuperado'

/**
 * CX6 (P1-1) · La confirmación «Progreso recuperado» de la portada de un instituto. La portada la monta siempre para una cuenta: tras el
 * refresco del traspaso la cookie ya no está y `TraspasoDelPortal` se desmonta, así que la línea vive acá y llega por la marca.
 * Se lee y se borra una sola vez; sin marca, la región queda vacía (fuera de la vista, pero ya anunciable).
 */
export function RecuperadoDelPortal() {
  const [recuperado, setRecuperado] = useState(false)

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(MARCA_DE_RECUPERADO) === null) return
      window.sessionStorage.removeItem(MARCA_DE_RECUPERADO)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo se lee en el navegador, después de hidratar
      setRecuperado(true)
    } catch {
      // sin sessionStorage (navegación privada estricta): la línea simplemente no sale
    }
  }, [])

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
