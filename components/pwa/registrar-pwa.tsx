'use client'

import { useEffect } from 'react'
import { escucharInstalacion } from '@/lib/instalar-cliente'
import { instalarAvisoDeSesionVencida } from '@/lib/sesion-vencida'

/**
 * Ronda X · X4 — Registra el service worker (sólo en producción: en `next dev`
 * un caché viejo confunde más de lo que ayuda) y empieza a escuchar el aviso
 * de instalación del navegador.
 */
export function RegistrarPwa() {
  useEffect(() => {
    // LS442: el envoltorio de fetch (sesión vencida y tope de tiempo) también cubre las pantallas públicas y de entrada, que no montan el aviso.
    instalarAvisoDeSesionVencida()
    escucharInstalacion()
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Sin service worker la app anda igual: sólo no se instala ni muestra "sin conexión".
    })
  }, [])
  return null
}
