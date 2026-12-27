'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useReducedMotion } from 'framer-motion'

/** EQD8.2 · El borde que marca lo que se vino a buscar: más grueso y separado, no solo de otro color. */
export const CLASES_DE_DESTACADA = 'data-[destacada]:outline data-[destacada]:outline-[3px] data-[destacada]:outline-offset-2 data-[destacada]:outline-foco'

/**
 * EQD8.2 · `?destacar=<id>` (del buscador): lleva a la tarjeta, le da el foco y la marca. Se reintenta cuando cambia la
 * lista (`lista`) y se saca de la URL al encontrarla. Si ya no está, queda la lista como siempre.
 */
export function useDestacar(atributo: 'data-tarea-id' | 'data-materia-id', lista: unknown): string {
  const parametros = useSearchParams()
  const crudo = parametros?.get('destacar') ?? ''
  const pedido = /^\d+$/.test(crudo) ? crudo : ''
  const quieto = useReducedMotion()
  useEffect(() => {
    if (!pedido) return
    const tarjeta = document.querySelector<HTMLElement>(`[${atributo}="${pedido}"]`)
    if (!tarjeta) return
    document.querySelectorAll('[data-destacada]').forEach((el) => el.removeAttribute('data-destacada'))
    tarjeta.setAttribute('data-destacada', '')
    tarjeta.tabIndex = -1
    tarjeta.focus({ preventScroll: true })
    tarjeta.scrollIntoView({ block: 'center', behavior: quieto ? 'auto' : 'smooth' })
    const url = new URL(window.location.href)
    url.searchParams.delete('destacar')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }, [pedido, lista, atributo, quieto])
  return pedido
}
