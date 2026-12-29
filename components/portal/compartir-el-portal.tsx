'use client'

import { useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import { urlDelSitio } from '@/lib/sitio'
import { PORTAL_DE_LA_COORDINACION, PORTAL_VUELTA as T } from '@/lib/textos'

/**
 * C339 · Pasar el link del portal: la hoja de compartir del aparato y, si no hay, al portapapeles. Comparte solo `/i/<slug>` (sin
 * el paso ni nada de quien lo comparte). Sin portapapeles, el link queda escrito para copiarlo a mano.
 */
/** Como `urlDelPedido` (AO7): el dominio propio si está cargado; si no, el de esta pantalla (staging o una preview no comparten producción). */
function baseDelLink(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  return env && /^https?:\/\//.test(env) ? urlDelSitio() : window.location.origin
}

export function CompartirElPortal({ slug, instituto, soloCopiar = false }: { slug: string; instituto: string; /** C605: la coordinación copia el link, sin la hoja de compartir. */ soloCopiar?: boolean }) {
  const [aviso, setAviso] = useState('')
  const [linkAMano, setLinkAMano] = useState('')
  const apagarAviso = useAvisoTemporal(4000)

  const enCurso = useRef(false)
  const [ocupado, setOcupado] = useState(false)

  async function compartir() {
    if (enCurso.current) return // un doble toque no abre dos hojas
    enCurso.current = true
    setOcupado(true)
    try {
      await pasarElLink()
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }

  async function pasarElLink() {
    const url = `${baseDelLink()}/i/${slug}`
    setAviso('')
    setLinkAMano('')
    if (!soloCopiar && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: T.metaTitulo(instituto), url })
        return
      } catch (error) {
        const nombre = (error as { name?: string } | null)?.name
        if (nombre === 'AbortError' || nombre === 'InvalidStateError') return // cerró la hoja, o ya había una abierta
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setAviso(T.copiado)
      apagarAviso(() => setAviso(''))
    } catch {
      setLinkAMano(url)
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Boton variante="secundario" onClick={() => void compartir()} aria-disabled={ocupado || undefined}>
        {soloCopiar ? PORTAL_DE_LA_COORDINACION.copiar : T.compartir}
      </Boton>
      <p role="status" className="nota min-h-5 max-w-full text-texto">
        {aviso}
        {linkAMano && (
          <>
            {T.copiaEsteLink} <span className="select-all break-all">{linkAMano}</span>
          </>
        )}
      </p>
    </div>
  )
}
