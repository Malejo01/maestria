'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useReducedMotion } from 'framer-motion'

/** EQD8.2 · El borde que marca lo que se vino a buscar: más grueso y separado, no solo de otro color. */
export const CLASES_DE_DESTACADA = 'data-[destacada]:outline data-[destacada]:outline-[3px] data-[destacada]:outline-offset-2 data-[destacada]:outline-foco'

/** Saca `?destacar=` de la URL, si sigue siendo ese pedido. Sin entrada nueva: «Atrás» no vuelve a destacar. */
function sacarDeLaUrl(pedido: string) {
  const url = new URL(window.location.href)
  if (url.searchParams.get('destacar') !== pedido) return
  url.searchParams.delete('destacar')
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
}

/**
 * EQD8.2 · `?destacar=<id>` (del buscador): lleva a la tarjeta de esa sección, le da el foco y la marca. Se reintenta
 * cuando cambia la lista (`lista`). `completa`: la lista está leída y sin filtros, así que si no está es que no existe.
 *
 * Se busca y se limpia la URL en el turno siguiente, por dos motivos: la pestaña que recién se eligió todavía no montó
 * sus tarjetas, y Next recién se entera de los `replaceState` en un efecto suyo, que en una carga entera corre después de
 * los de la pantalla (seguía creyendo en `?destacar=<id>` y volver a buscar lo mismo no le cambiaba nada).
 */
export function useDestacar(atributo: 'data-tarea-id' | 'data-materia-id', seccion: 'tareas' | 'materias', lista: unknown, completa: boolean): string {
  const parametros = useSearchParams()
  const crudo = parametros?.get('destacar') ?? ''
  const pedido = parametros?.get('seccion') === seccion && /^\d+$/.test(crudo) ? crudo : ''
  const quieto = useReducedMotion()
  useEffect(() => {
    if (!pedido) return
    const turno = window.setTimeout(() => {
      const tarjeta = document.querySelector<HTMLElement>(`[${atributo}="${pedido}"]`)
      if (tarjeta) {
        document.querySelectorAll('[data-destacada]').forEach((el) => el.removeAttribute('data-destacada'))
        tarjeta.setAttribute('data-destacada', '')
        tarjeta.tabIndex = -1
        tarjeta.focus({ preventScroll: true })
        tarjeta.scrollIntoView({ block: 'center', behavior: quieto ? 'auto' : 'smooth' })
      } else if (!completa) return
      sacarDeLaUrl(pedido)
    }, 0)
    return () => window.clearTimeout(turno)
  }, [pedido, lista, completa, atributo, quieto])
  return pedido
}
