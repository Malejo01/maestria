'use client'

import { useSyncExternalStore } from 'react'

/**
 * AG3 · Un almacén chico para que la campanita y «Para hoy» compartan los
 * avisos sin leer sin pedirlos dos veces. La campanita publica lo que lee;
 * «Para hoy» lo muestra y puede pedirle que se abra (`abrirAvisos`).
 */
interface Estado {
  /** null = la campanita todavía no leyó. */
  sinLeer: number | null
  /** Sube cada vez que algo pide abrir la campanita. */
  pedidosDeApertura: number
}

let estado: Estado = { sinLeer: null, pedidosDeApertura: 0 }
const oyentes = new Set<() => void>()

function cambiar(siguiente: Estado) {
  estado = siguiente
  oyentes.forEach((o) => o())
}

const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => {
    oyentes.delete(o)
  }
}

export function publicarSinLeer(n: number) {
  if (estado.sinLeer !== n) cambiar({ ...estado, sinLeer: n })
}

export function abrirAvisos() {
  cambiar({ ...estado, pedidosDeApertura: estado.pedidosDeApertura + 1 })
}

export const useAvisosSinLeer = () =>
  useSyncExternalStore(suscribir, () => estado.sinLeer, () => null)

export const usePedidosDeApertura = () =>
  useSyncExternalStore(suscribir, () => estado.pedidosDeApertura, () => 0)

/** Sólo para los tests. */
export function reiniciarAlmacenDeAvisos() {
  estado = { sinLeer: null, pedidosDeApertura: 0 }
  oyentes.forEach((o) => o())
}
