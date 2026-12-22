'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'

/**
 * COM9c · El `<summary>` de un `<details>` con chevron que gira y `aria-expanded`: sin esto «Prefiero practicar sin diagnóstico»
 * parecía una etiqueta. Mira el atributo `open` del plegable (también cuando lo abre la página por fuera).
 */
export function ResumenDesplegable({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const [abierto, setAbierto] = useState(false)
  const sinMovimiento = useReducedMotion()

  useEffect(() => {
    const detalles = ref.current?.parentElement
    if (!(detalles instanceof HTMLDetailsElement)) return
    const leer = () => setAbierto(detalles.open)
    leer()
    const observador = new MutationObserver(leer)
    observador.observe(detalles, { attributes: true, attributeFilter: ['open'] })
    return () => observador.disconnect()
  }, [])

  return (
    <summary ref={ref} className={className} aria-expanded={abierto}>
      <span className="min-w-0 flex-1">{children}</span>
      <motion.span className="ml-2 inline-flex shrink-0" aria-hidden="true" animate={{ rotate: abierto ? 180 : 0 }} transition={{ duration: sinMovimiento ? 0 : 0.18 }}>
        <ChevronDown className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      </motion.span>
    </summary>
  )
}
