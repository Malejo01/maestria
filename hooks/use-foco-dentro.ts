'use client'

import { useEffect, type RefObject } from 'react'

export const CONTROLES = 'button, [href], input, select, textarea, summary, [contenteditable="true"], [tabindex]:not([tabindex="-1"])'

/** Los controles que se pueden tocar: habilitados (también por un `fieldset` deshabilitado), no inertes, visibles y dibujados. */
function controlesDe(capa: HTMLElement, tambien?: string): HTMLElement[] {
  const raices = [capa, ...(tambien ? Array.from(document.querySelectorAll<HTMLElement>(tambien)) : [])]
  return raices.flatMap((r) => Array.from(r.querySelectorAll<HTMLElement>(CONTROLES))).filter(
    (el) =>
      !el.matches(':disabled') &&
      !el.closest('[inert]') &&
      getComputedStyle(el).visibility !== 'hidden' &&
      (el.offsetParent !== null || el.getClientRects().length > 0),
  )
}

/**
 * CS3 · El foco da la vuelta dentro de una capa modal propia (no Radix, que ya lo hace). `inert` en el fondo (useFondoInerte)
 * frena a Tab dentro de la página, pero al pasar el último control el foco salía del documento, a la barra del navegador.
 *
 * Con `activa` en true hay un solo `keydown` en el documento: Tab en el último control va al primero, Mayús+Tab en el primero
 * va al último y, si el foco está fuera de la capa, Tab lo trae al primero. COM9b: `tambien` (un selector) suma al recorrido los controles de otro bloque que queda usable fuera de la capa (el botón de reportar), al final. Sin controles, el foco va a la capa (que lleva
 * `tabIndex={-1}`). No actúa con un diálogo de Radix abierto encima. No toca el foco inicial, Escape ni la vuelta del foco.
 */
export function useFocoDentro(capa: RefObject<HTMLElement | null>, activa: boolean, tambien?: string) {
  useEffect(() => {
    if (!activa) return
    const alApretar = (e: KeyboardEvent) => {
      const elemento = capa.current
      if (e.key !== 'Tab' || !elemento || e.defaultPrevented) return
      // COM9g: una capa inerte (otro diálogo modal quedó encima, el panel del reporte) no maneja el foco: lo maneja el de arriba.
      if (elemento.closest('[inert]')) return
      // Un diálogo de Radix (Dialog, o AlertDialog que es `alertdialog`) abierto encima de la capa maneja su propio foco.
      const encima = Array.from(document.querySelectorAll('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')).some((d) => !elemento.contains(d))
      if (encima) return
      const tocables = controlesDe(elemento, tambien)
      if (tocables.length === 0) {
        e.preventDefault()
        elemento.focus({ preventScroll: true })
        return
      }
      const primero = tocables[0]
      const ultimo = tocables[tocables.length - 1]
      const actual = document.activeElement
      if (!elemento.contains(actual) && !(tambien && actual instanceof Element && actual.closest(tambien))) {
        e.preventDefault()
        primero.focus()
      } else if (e.shiftKey && (actual === primero || actual === elemento)) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && actual === ultimo) {
        e.preventDefault()
        primero.focus()
      }
    }
    document.addEventListener('keydown', alApretar)
    return () => document.removeEventListener('keydown', alApretar)
  }, [capa, activa, tambien])
}
