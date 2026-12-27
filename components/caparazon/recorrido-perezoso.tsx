'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { crearCarga } from '@/lib/carga-perezosa'

/** EQC14.1 · El globo del recorrido es sólo del docente. Si no llega (sin red), se vuelve a pedir al navegar. */
const carga = crearCarga(() => import('@/components/sistema/recorrido'))

export function Recorrido() {
  const camino = usePathname()
  const modulo = useSyncExternalStore(carga.suscribir, carga.leer, () => null)
  useEffect(() => {
    if (!modulo) void carga.pedir().catch(() => {})
  }, [modulo, camino])
  return modulo ? <modulo.Recorrido /> : null
}
