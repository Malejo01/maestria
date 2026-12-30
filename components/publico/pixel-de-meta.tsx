'use client'

import Script from 'next/script'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { useConsentimiento } from '@/lib/consentimiento-hook'
import { hayMarcaSinPixel } from '@/lib/pixel-guardia'
import { AvisoDeCookies } from './aviso-de-cookies'

/** El id de un píxel son solo dígitos; cualquier otra cosa no se carga (se escribe dentro de un script). */
export function pixelIdValido(id: string | null | undefined): id is string {
  return typeof id === 'string' && /^\d{5,20}$/.test(id.trim())
}

const sinSuscripcion = () => () => {}
/** BU1: la marca que deja el proxy cuando ve a un alumno o a un invitado. En el servidor y al hidratar cuenta como puesta: ante la duda, sin píxel. */
function useMarcaSinPixel(): boolean {
  return useSyncExternalStore(sinSuscripcion, () => hayMarcaSinPixel(document.cookie), () => true)
}

/**
 * AW3 · Píxel de Meta. Solo en /profes, /precios y /sign-in (lo exige
 * tests/aw3-pixel-solo-en-tres-paginas.test.ts). Carga solo si hay `pixelId`
 * y la cookie de consentimiento dice `si`, y el proxy no marcó al visitante como alumno o invitado (BU1, C16); dispara PageView y, con
 * `verContenido`, ViewContent. Incluye el aviso de cookies.
 * L60-1: el script queda vivo al navegar dentro de la app, así que no sigue los cambios de URL ni captura clics solo:
 * sin eso, quien entra por email desde el ingreso mandaba eventos desde las pantallas de alumno.
 * L62: por lo mismo, al llegar sin recargar a otra pantalla que sí lo lleva («Empezar gratis» → el ingreso), la vista la
 * cuenta este componente al montarse.
 */
export function PixelDeMeta({ pixelId, verContenido = false }: { pixelId?: string | null; verContenido?: boolean }) {
  const consentimiento = useConsentimiento()
  const marcado = useMarcaSinPixel()
  const activo = pixelIdValido(pixelId) && !marcado
  const aceptado = activo && consentimiento === 'si'
  const contado = useRef(false)

  // De layout: corre antes que el efecto de <Script>. Si `fbq` ya existe, lo dejó otra pantalla y el script no vuelve a
  // correr; si no existe, la primera vista la manda el script.
  useLayoutEffect(() => {
    if (!aceptado || contado.current) return
    contado.current = true
    const { fbq } = window as unknown as { fbq?: (...args: string[]) => void }
    if (!fbq) return
    fbq('track', 'PageView')
    if (verContenido) fbq('track', 'ViewContent')
  }, [aceptado, verContenido])

  if (!activo) return null
  const id = pixelId.trim()

  return (
    <>
      <AvisoDeCookies />
      {consentimiento === 'si' && (
        <Script id="pixel-de-meta" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');window.fbq.disablePushState=true;fbq('set','autoConfig',false,'${id}');fbq('init','${id}');fbq('track','PageView');${verContenido ? "fbq('track','ViewContent');" : ''}`}
        </Script>
      )}
    </>
  )
}
