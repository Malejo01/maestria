'use client'

import type { ComponentProps, MouseEvent } from 'react'
import { useReducedMotion } from 'framer-motion'

/**
 * L10-3 · Un ancla a una sección de la misma página que no agrega una entrada al historial (esa entrada queda con
 * `history.state = null` y «atrás» en el cuestionario solo se atiende sobre una de Next). El clic baja a la sección y le
 * pasa el foco, como el atajo de `temas-de-tu-profe.tsx`. El `href` queda: sin JS, o abriendo en otra pestaña, es un enlace común.
 */
export function AnclaASeccion({ destino, onClick, ...resto }: Omit<ComponentProps<'a'>, 'href'> & { destino: string }) {
  const sinMovimiento = useReducedMotion()

  const bajar = (evento: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(evento)
    if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return
    const seccion = document.getElementById(destino)
    if (!seccion) return
    evento.preventDefault()
    if (!seccion.hasAttribute('tabindex')) seccion.setAttribute('tabindex', '-1')
    // Sin `preventScroll` el foco salta de golpe y el desplazamiento suave no se ve.
    seccion.focus({ preventScroll: true })
    seccion.scrollIntoView?.({ block: 'start', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }

  return <a {...resto} href={`#${destino}`} onClick={bajar} />
}
