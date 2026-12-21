'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * CP6 · El último control que tuvo el foco (con teclado o mouse) mientras no había una capa abierta. Un botón que se
 * deshabilita al apretarlo («Empezar tarea» mientras abre el cuestionario) deja el foco en `<body>` ANTES de que la
 * capa se abra, y sin esto no habría a quién devolverlo.
 */
interface Toque {
  el: HTMLElement
  en: number
}
let ultimoConFoco: Toque | null = null
let ultimoTocado: Toque | null = null
/** Cuánto vale «el último control enfocado o tocado»: sólo si el foco se perdió en el mismo gesto que abrió la capa. */
const VIGENCIA_MS = 10_000
const CONTROLES = 'button, a, [tabindex], input, select, textarea'
/**
 * La marca va en `globalThis`: con HMR el módulo se evalúa de nuevo (y `escuchando` local se reiniciaría). Guarda cómo
 * quitar los listeners de la evaluación anterior, que apuntan a las variables viejas, antes de poner los nuevos.
 */
const MARCA_ESCUCHANDO = '__maestriaFocoEscuchando'

export function escucharElFoco() {
  if (typeof document === 'undefined') return
  const g = globalThis as unknown as Record<string, (() => void) | undefined>
  if (g[MARCA_ESCUCHANDO]) return
  const alEnfocar = (e: FocusEvent) => {
    if (e.target instanceof HTMLElement && e.target !== document.body) {
      ultimoConFoco = { el: e.target, en: performance.now() }
    }
  }
  // Safari y Firefox de Mac no enfocan un botón al hacer clic: no hay `focusin`, pero sí `pointerdown`.
  const alTocar = (e: Event) => {
    const control = e.target instanceof Element ? e.target.closest<HTMLElement>(CONTROLES) : null
    if (control && control !== document.body) ultimoTocado = { el: control, en: performance.now() }
  }
  document.addEventListener('focusin', alEnfocar)
  document.addEventListener('pointerdown', alTocar, true)
  g[MARCA_ESCUCHANDO] = () => {
    document.removeEventListener('focusin', alEnfocar)
    document.removeEventListener('pointerdown', alTocar, true)
    g[MARCA_ESCUCHANDO] = undefined
  }
}

// HMR: si esta evaluación reemplaza a una anterior, se sueltan los listeners viejos para no duplicarlos.
;(globalThis as unknown as Record<string, (() => void) | undefined>)[MARCA_ESCUCHANDO]?.()

// Al cargar el módulo (lo importa `app-guards`, siempre montado): la capa del cuestionario se baja recién al empezar,
// y para entonces el botón que la abrió ya perdió el foco.
escucharElFoco()

/** El más reciente entre el último control enfocado y el último tocado, si sigue en la página y tiene menos de ~10 s. */
function recienEnfocado(): HTMLElement | null {
  // Un nodo desconectado no se retiene.
  if (ultimoConFoco && !ultimoConFoco.el.isConnected) ultimoConFoco = null
  if (ultimoTocado && !ultimoTocado.el.isConnected) ultimoTocado = null
  const ahora = performance.now()
  let mejor: Toque | null = null
  for (const t of [ultimoConFoco, ultimoTocado]) {
    if (t && ahora - t.en < VIGENCIA_MS && (!mejor || t.en >= mejor.en)) mejor = t
  }
  return mejor?.el ?? null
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
        // No se limpia `previo`: en StrictMode este cleanup es simulado y la capa todavía tiene que cerrarse de verdad.
        // Lo limpia la rama `!activa` de arriba después de cada cierre real.
        destino.focus({ preventScroll: true })
      }
    }
  }, [activa])
}
