'use client'

import Script from 'next/script'
import { useEffect, useState } from 'react'
import { EVENTO_CONSENTIMIENTO, leerConsentimientoDelNavegador, type Consentimiento } from '@/lib/consentimiento-cookies'
import { AvisoDeCookies } from './aviso-de-cookies'

/** El id de un píxel son solo dígitos; cualquier otra cosa no se carga (se escribe dentro de un script). */
export function pixelIdValido(id: string | null | undefined): id is string {
  return typeof id === 'string' && /^\d{5,20}$/.test(id.trim())
}

/**
 * AW3 · Píxel de Meta. Solo en /profes, /precios y /sign-in (lo exige
 * tests/aw3-pixel-solo-en-tres-paginas.test.ts). Carga solo si hay `pixelId`
 * y la cookie de consentimiento dice `si`; dispara PageView y, con
 * `verContenido`, ViewContent. Incluye el aviso de cookies.
 */
export function PixelDeMeta({ pixelId, verContenido = false }: { pixelId?: string | null; verContenido?: boolean }) {
  const [consentimiento, setConsentimiento] = useState<Consentimiento | null>(null)
  const activo = pixelIdValido(pixelId)

  useEffect(() => {
    setConsentimiento(leerConsentimientoDelNavegador())
    const alCambiar = () => setConsentimiento(leerConsentimientoDelNavegador())
    window.addEventListener(EVENTO_CONSENTIMIENTO, alCambiar)
    return () => window.removeEventListener(EVENTO_CONSENTIMIENTO, alCambiar)
  }, [])

  if (!activo) return null
  const id = pixelId.trim()

  return (
    <>
      <AvisoDeCookies />
      {consentimiento === 'si' && (
        <Script id="pixel-de-meta" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${id}');fbq('track','PageView');${verContenido ? "fbq('track','ViewContent');" : ''}`}
        </Script>
      )}
    </>
  )
}
