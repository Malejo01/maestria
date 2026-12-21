'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * CP6 · El último control que tuvo el foco (con teclado o mouse) mientras no había una capa abierta. Un botón que se
 * deshabilita al apretarlo («Empezar tarea» mientras abre el cuestionario) deja el foco en `<body>` ANTES de que la
 * capa se abra, y sin esto no habría a quién devolverlo.
 */
let ultimoConFoco: HTMLElement | null = null
let ultimoConFocoEn = 0
/** Cuánto vale «el último control enfocado»: sólo si el foco se perdió en el mismo gesto que abrió la capa. */
const VIGENCIA_MS = 10_000
let escuchando = false
export function escucharElFoco() {
  if (escuchando || typeof document === 'undefined') return
  escuchando = true
  document.addEventListener('focusin', (e) => {
    if (e.target instanceof HTMLElement && e.target !== document.body) {
      ultimoConFoco = e.target
      ultimoConFocoEn = performance.now()
    }
  })
}

// Al cargar el módulo (lo importa `app-guards`, siempre montado): la capa del cuestionario se baja recién al empezar,
// y para entonces el botón que la abrió ya perdió el foco.
escucharElFoco()

/** El último control enfocado, si sigue en la página y se enfocó hace menos de ~10 s; si no, lo olvida. */
function recienEnfocado(): HTMLElement | null {
  if (ultimoConFoco && !ultimoConFoco.isConnected) ultimoConFoco = null
  if (!ultimoConFoco) return null
  return performance.now() - ultimoConFocoEn < VIGENCIA_MS ? ultimoConFoco : null
}

/** `CSS.escape` donde existe (jsdom no lo trae); si no, escapa comillas y barras para un valor entre comillas dobles. */
function escaparParaSelector(valor: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(valor)
  return valor.replace(/["\\]/g, '\\$&')
}

function esVisible(el: HTMLElement): boolean {
  if (el.closest('[hidden]')) return false
  const estilo = getComputedStyle(el)
  return estilo.display !== 'none' && estilo.visibility !== 'hidden'
}

/** El identificador estable (`data-foco-id`) de un control, para reencontrarlo si la pantalla lo dibuja de nuevo. */
function idDeFoco(el: HTMLElement | null): string | null {
  return el?.dataset.focoId ?? null
}

/**
 * LS400 · Una capa propia (no Radix, que ya lo hace) tiene que devolver el foco al control que la abrió cuando se
 * cierra: si no, el foco cae en `<body>` y quien navega con teclado o lector de pantalla empieza otra vez de arriba.
 *
 * Con `activa` en true recuerda quién tenía el foco (antes de que la capa se lo lleve); al pasar a false, o al
 * desmontarse, se lo devuelve, pero SÓLO si el foco quedó perdido (en `<body>`): si la capa o la pantalla ya lo
 * mandaron a un control concreto (el botón señalado de un recorrido, por ejemplo), no se lo pisa. Si el control ya
 * no existe, no hace nada.
 *
 * CP6: (a) si el foco ya estaba en `<body>` al abrirse la capa, se usa el último control enfocado; (b) si el control
 * fue reemplazado por otro nodo (la pantalla se volvió a dibujar), se busca el que lleva el mismo `data-foco-id`.
 */
export function useDevolverElFoco(activa: boolean) {
  const previo = useRef<HTMLElement | null>(null)
  const idPrevio = useRef<string | null>(null)

  // Layout: corre antes que los efectos que llevan el foco adentro de la capa.
  useLayoutEffect(() => {
    if (!activa) return
    escucharElFoco()
    const actual = document.activeElement
    const conFoco = actual instanceof HTMLElement && actual !== document.body ? actual : null
    // Idempotente: StrictMode (y los re-renders) repiten la activación con el foco ya dentro de la capa.
    if (previo.current) return
    previo.current = conFoco ?? recienEnfocado()
    idPrevio.current = idDeFoco(previo.current)
  }, [activa])

  // Pasivo: la capa ya salió del DOM cuando esto corre, así que «el foco perdido» ya es `<body>`.
  useEffect(() => {
    if (!activa) {
      // Ya se cerró (y el cleanup de abajo ya devolvió el foco): se olvida lo recordado.
      previo.current = null
      idPrevio.current = null
      return
    }
    return () => {
      let destino = previo.current
      const id = idPrevio.current
      if ((!destino || !destino.isConnected) && id) {
        const candidatos = Array.from(document.querySelectorAll<HTMLElement>(`[data-foco-id="${escaparParaSelector(id)}"]`))
        destino = candidatos.find(esVisible) ?? candidatos[0] ?? null
      }
      if (!destino || !destino.isConnected) return
      const ahora = document.activeElement
      if (!ahora || ahora === document.body) {
        destino.focus({ preventScroll: true })
        previo.current = null
        idPrevio.current = null
      }
    }
  }, [activa])
}
