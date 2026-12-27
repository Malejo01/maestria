'use client'

import { useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import { urlDelSitio } from '@/lib/sitio'
import { PORTAL_VUELTA as T } from '@/lib/textos'

/**
 * C339 · Pasar el link del portal: la hoja de compartir del aparato y, si no hay, al portapapeles. Comparte solo `/i/<slug>` (sin
 * el paso ni nada de quien lo comparte). Sin portapapeles, el link queda escrito para copiarlo a mano.
 */
export function CompartirElPortal({ slug, instituto }: { slug: string; instituto: string }) {
  const [aviso, setAviso] = useState('')
  const apagarAviso = useAvisoTemporal(4000)

  async function compartir() {
    const url = `${urlDelSitio()}/i/${slug}`
    setAviso('')
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: T.metaTitulo(instituto), url })
        return
      } catch (error) {
        if ((error as { name?: string } | null)?.name === 'AbortError') return // cerró la hoja
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setAviso(T.copiado)
      apagarAviso(() => setAviso(''))
    } catch {
      setAviso(url)
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Boton variante="secundario" onClick={() => void compartir()}>
        {T.compartir}
      </Boton>
      <p role="status" className="nota min-h-5 max-w-full select-all break-all text-texto">
        {aviso}
      </p>
    </div>
  )
}
