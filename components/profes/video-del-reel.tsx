'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * AU1: el video de /profes. No baja nada hasta que entra en pantalla
 * (`preload="none"` y sin `<source>` hasta verse), y sólo se reproduce solo si
 * la persona no pidió movimiento reducido. Siempre con controles y sin audio.
 */
export function VideoDelReel({
  src,
  poster,
  etiqueta,
}: {
  src: string
  poster: string
  etiqueta: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [visible, setVisible] = useState(false)
  // L60-2: el póster está muy abajo; se pide recién cuando el video está por entrar en pantalla.
  const [cerca, setCerca] = useState(false)

  useEffect(() => {
    const el = video.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sin IntersectionObserver en el navegador, el video se muestra directo
      setVisible(true)
      setCerca(true)
      return
    }
    const porAcercarse = new IntersectionObserver(([entrada]) => entrada?.isIntersecting && setCerca(true), { rootMargin: '300px' })
    porAcercarse.observe(el)
    const observador = new IntersectionObserver(
      ([entrada]) => {
        const dentro = entrada?.isIntersecting === true
        if (dentro) setVisible(true)
        if (!dentro) el.pause?.()
      },
      { threshold: 0.5 },
    )
    observador.observe(el)
    return () => {
      porAcercarse.disconnect()
      observador.disconnect()
    }
  }, [])

  useEffect(() => {
    const el = video.current
    if (!visible || !el) return
    el.load?.()
    const sinMovimiento = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!sinMovimiento) void el.play?.()?.catch?.(() => {})
  }, [visible])

  return (
    <video
      ref={video}
      className="size-full object-cover"
      controls
      muted
      playsInline
      preload="none"
      poster={cerca ? poster : undefined}
      aria-label={etiqueta}
      data-video-profes
    >
      {visible && <source src={src} type="video/mp4" />}
    </video>
  )
}
