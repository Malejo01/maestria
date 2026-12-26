'use client'

import { useEffect, useRef } from 'react'
import { ATRIBUTO_DE_LA_CAPA } from '@/lib/reserva-del-reporte'

/**
 * EQC5.1 · El botón «atrás» del teléfono con la capa del cuestionario abierta. La capa agrega una entrada al historial (misma
 * dirección, con el estado de Next, que si no recarga la página). Cuando «atrás» la saca, se vuelve a ella con `forward()` (sin
 * agregar otra: Chrome saltea las que se agregan sin un toque) y recién ahí se atiende: primero el diálogo de arriba, después lo que
 * haya registrado la pantalla de la capa; sin nada registrado (cargando) se queda como está.
 *
 * Si el navegador no deja agregar la entrada o no se mueve cuando se le pide, se deja de interceptar: «atrás» hace lo de siempre
 * (cambia la pantalla de abajo). Cada «atrás» pide a lo sumo un `forward()`, así que no hay ida y vuelta posible.
 */
const MARCA = 'capaDelCuestionario'
const DIALOGOS = `[role="dialog"]:not([${ATRIBUTO_DE_LA_CAPA}]):not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"])`
/** Cuánto se espera a que el navegador avise que se movió. */
const ESPERA_DEL_NAVEGADOR_MS = 800

type Atencion = { current: () => void }
const atienden: Atencion[] = []

/** La capa está abierta y quiere su entrada. */
let abierta = false
/** Hay una entrada nuestra en el historial, y dónde estaba parado el navegador al ponerla. */
let puesta: { largo: number; url: string } | null = null
/** Un `back()` o `forward()` pedido que todavía no llegó. */
let enCamino: 'soltando' | 'volviendo' | null = null
let plazo: number | undefined
let alSoltar: (() => void)[] = []
let oyendo = false

const anotar = () => {
  puesta = { largo: window.history.length, url: window.location.href }
}

function poner() {
  if (!oyendo) {
    window.addEventListener('popstate', alMoverse)
    oyendo = true
  }
  if (enCamino) return
  try {
    // Ya estamos parados en una nuestra (recarga de la página, doble montaje): se usa esa.
    if (!window.history.state?.[MARCA]) window.history.pushState({ ...window.history.state, [MARCA]: true }, '')
    anotar()
  } catch {
    // Safari corta si se piden demasiadas seguidas: esta vez no se intercepta.
    puesta = null
  }
}

/** ¿Seguimos parados en nuestra entrada? Next puede reescribir su estado; una navegación agrega otra o cambia la dirección. */
function arriba() {
  if (!puesta) return false
  return Boolean(window.history.state?.[MARCA]) || (window.history.length === puesta.largo && window.location.href === puesta.url)
}

function soltado() {
  const esperando = alSoltar
  alSoltar = []
  esperando.forEach((seguir) => seguir())
}

function mover(hacia: 'soltando' | 'volviendo') {
  enCamino = hacia
  plazo = window.setTimeout(() => {
    // No se movió (o no avisó): se abandona la entrada. Quien esperaba para salir, sigue.
    enCamino = null
    puesta = null
    soltado()
  }, ESPERA_DEL_NAVEGADOR_MS)
  if (hacia === 'soltando') window.history.back()
  else window.history.forward()
}

/**
 * Saca la entrada de la capa y avisa cuando el historial quedó como antes de abrirla. Quien sale de la capa navegando lo espera
 * antes: así la pantalla nueva no deja en el medio una entrada repetida ni compite con este `back()`.
 */
export function soltarLaEntrada(): Promise<void> {
  // Quien la pide se va: no se vuelve a poner aunque la capa siga montada un momento más.
  abierta = false
  if (!enCamino && !arriba()) {
    puesta = null
    return Promise.resolve()
  }
  return new Promise((seguir) => {
    alSoltar.push(seguir)
    if (!enCamino) mover('soltando')
  })
}

function atender() {
  // Los que quedaron tapados por la capa están inertes: no cuentan.
  if (Array.from(document.querySelectorAll(DIALOGOS)).some((d) => !d.closest('[inert]'))) {
    // Radix (y el panel de reporte) cierran con Escape solo el de más arriba.
    ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
    return
  }
  atienden.at(-1)?.current()
}

function alMoverse(evento: PopStateEvent) {
  const venia = enCamino
  enCamino = null
  window.clearTimeout(plazo)
  if (venia === 'soltando') {
    puesta = null
    soltado()
    if (abierta) poner()
  } else if (venia === 'volviendo') {
    // Se cerró (o alguien pidió salir) mientras volvíamos.
    if (!abierta || alSoltar.length) void soltarLaEntrada()
    else atender()
  } else if (evento.state?.[MARCA]) {
    // Se llegó a una nuestra (un regreso que tardó, o «adelante»): se vuelve a usar.
    if (abierta) anotar()
  } else if (puesta && abierta) {
    mover('volviendo')
  }
}

/** Para la capa: su entrada en el historial mientras está abierta. */
export function useEntradaDeAtras(activa: boolean) {
  useEffect(() => {
    if (!activa) return
    abierta = true
    poner()
    return () => {
      abierta = false
      // En el turno siguiente: StrictMode desmonta y vuelve a montar enseguida.
      queueMicrotask(() => {
        if (!abierta) void soltarLaEntrada()
      })
    }
  }, [activa])
}

/** Para la pantalla que está dentro de la capa: qué hace «atrás» en ella. Manda la última que se registró. */
export function useAtras(alVolver: () => void, activo = true) {
  const atencion = useRef(alVolver)
  useEffect(() => {
    atencion.current = alVolver
  })
  useEffect(() => {
    if (!activo) return
    atienden.push(atencion)
    return () => {
      atienden.splice(atienden.lastIndexOf(atencion), 1)
    }
  }, [activo])
}
