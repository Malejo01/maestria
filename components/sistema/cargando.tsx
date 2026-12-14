'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { cn } from '@/lib/utils'

/**
 * El ícono de "esto está trabajando". Gira con Framer Motion, como toda
 * animación del sistema, y con `prefers-reduced-motion` se queda quieto: el
 * texto que lo acompaña ya dice qué está pasando.
 *
 * Es decorativo: quien lo usa pone el texto (o un `sr-only`) al lado.
 */
export function Cargando({ className }: { className?: string }) {
  const sinMovimiento = useReducedMotion()

  return (
    <motion.span
      aria-hidden="true"
      className={cn('inline-flex size-4 shrink-0', className)}
      animate={sinMovimiento ? undefined : { rotate: 360 }}
      transition={{ duration: 0.9, ease: 'linear', repeat: Infinity }}
    >
      <Loader2 className="size-full" strokeWidth={TRAZO_ICONO} />
    </motion.span>
  )
}

/**
 * LS368 · Un girador con nombre: la región `role="status"` dice qué se está cargando (el ícono es decorativo y un lector de
 * pantalla no lo ve). Para las cargas de pantalla entera, donde antes había un girador solo en el medio.
 * Con `visible` el texto también se ve, al lado; si no, queda solo para el lector.
 */
export function CargandoConNombre({ etiqueta, visible = false, className }: { etiqueta: string; visible?: boolean; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={cn('flex items-center justify-center gap-2', className)}>
      <Cargando className="size-8 text-accion" />
      <span className={visible ? 'cuerpo-s text-texto-suave' : 'sr-only'}>{etiqueta}</span>
    </div>
  )
}
