'use client'

import { useEffect, useState } from 'react'
import { TRASPASO_DE_INVITADO as T } from '@/lib/textos'

/** Marca que `TraspasoDelPortal` deja en `sessionStorage` justo antes de releer la página: guarda el slug del portal y se lee una sola vez. */
export const MARCA_DE_RECUPERADO = 'maestria:traspaso-recuperado'
/** Evento de `window` que `TraspasoDelPortal` dispara al dejar la marca: si la portada no se remonta con el refresco, igual la lee. */
export const EVENTO_RECUPERADO = 'maestria:recuperado'

/** Una marca más vieja que esto no es de esta entrada (quedó de otra visita): se borra sin mostrarla. */
const VIGENCIA_DE_LA_MARCA_MS = 30_000

/** Lo que `TraspasoDelPortal` guarda: el slug del portal y cuándo. */
export function valorDeLaMarca(slug: string, ahora = Date.now()): string {
  return JSON.stringify({ slug, t: ahora })
}

function leer(): { slug: string; t: number } | null {
  const crudo = window.sessionStorage.getItem(MARCA_DE_RECUPERADO)
  if (crudo === null) return null
  try {
    const v = JSON.parse(crudo) as { slug?: unknown; t?: unknown }
    if (typeof v.slug === 'string' && typeof v.t === 'number') return v as { slug: string; t: number }
  } catch {
    // marca rota: se trata como ajena
  }
  return { slug: '', t: 0 }
}

/**
 * Al montar: muestra la marca de este portal si es reciente, y la borra siempre (se lee una sola vez).
 * Por el evento: la muestra sin borrarla, porque el `router.refresh()` que viene después remonta la portada y ese montaje la consume.
 */
function leerMarca(slug: string, mostrar: (v: boolean) => void, deEvento: boolean) {
  try {
    const marca = leer()
    if (marca === null) return
    const deEste = marca.slug === slug && Date.now() - marca.t < VIGENCIA_DE_LA_MARCA_MS
    if (!deEvento || !deEste) window.sessionStorage.removeItem(MARCA_DE_RECUPERADO)
    if (deEste) mostrar(true)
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
    leerMarca(slug, setRecuperado, false)
    const alLlegar = () => leerMarca(slug, setRecuperado, true)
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
