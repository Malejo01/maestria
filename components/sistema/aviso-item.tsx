'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AlarmClock,
  CircleCheckBig,
  ClipboardPlus,
  Flag,
  Flame,
  Lightbulb,
  RotateCcw,
  Megaphone,
  ListChecks,
  ListTodo,
  Trophy,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { horaRelativa } from '@/lib/avisos/armar'
import { ESTILO_EXTRA_DEL_AVISO, type Aviso, type IconoDeAviso, type RolDeAviso, type TonoDeAviso } from '@/lib/avisos/tipos'
import { AVISOS, AVISO_SEMANAL } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

const ICONO: Record<IconoDeAviso, LucideIcon> = {
  checkLista: ListChecks,
  personaMas: UserPlus,
  bandera: Flag,
  tareaNueva: ClipboardPlus,
  reloj: AlarmClock,
  diagnostico: ListTodo,
  resuelto: CircleCheckBig,
  trofeo: Trophy,
  llama: Flame,
  repaso: RotateCcw,
  novedad: Megaphone,
  sugerencia: Lightbulb,
}

/** El tinte del círculo por rol semántico. Sólo tokens de app/tokens.css. */
const TINTE: Record<RolDeAviso, string> = {
  exito: 'bg-logrado-fondo text-logrado',
  informacion: 'bg-accion-tenue text-accion',
  atencion: 'bg-flojo-fondo text-flojo',
}

/** DC3.2 · Tintes propios (sólo tokens): el círculo lleno de acento, distinto del tenue de Novedades. */
const TINTE_PROPIO: Record<TonoDeAviso, string> = {
  sugerencia: 'bg-accion text-texto-sobre-accion',
}

/**
 * P2 · Un aviso de la campanita (docente o alumno): ícono del tipo en un
 * círculo con el tinte de su rol, título corto en negrita, una línea de
 * detalle, la hora relativa y el punto de no leído. Toda la fila es un link.
 */
export function AvisoItem({
  aviso,
  ahora,
  indice = 0,
  onNavegar,
}: {
  aviso: Aviso
  ahora: Date
  /** Para escalonar la entrada. */
  indice?: number
  onNavegar?: () => void
}) {
  const sinMovimiento = useReducedMotion()
  const Icono = ICONO[aviso.icono]
  const extra = ESTILO_EXTRA_DEL_AVISO[aviso.tipo]
  const tinte = extra?.tono ? TINTE_PROPIO[extra.tono] : TINTE[aviso.rol]

  return (
    <motion.li
      initial={sinMovimiento ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={sinMovimiento ? { duration: 0 } : { duration: 0.18, delay: Math.min(indice, 8) * 0.03 }}
      data-aviso={aviso.tipo}
    >
      <div className="hover:bg-superficie-suave focus-within:bg-superficie-suave">
      <Link
        href={aviso.href}
        onClick={onNavegar}
        // Sin fondo para el no leído: lo marca el punto. Un fondo azul tenue se
        // comía el círculo de los avisos de información, que es del mismo tinte.
        className={cn('flex items-start gap-3 px-4 pt-3', aviso.accion ? 'pb-1' : 'pb-3')}
      >
        <span className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full', tinte)} aria-hidden="true">
          <Icono className="size-[18px]" strokeWidth={TRAZO_ICONO} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="cuerpo-s block font-bold text-texto">{aviso.titulo}</span>
          {aviso.tipo === 'resumenSemanal' ? (
            // AC5: el resumen de los lunes se lee entero (varias líneas) y lleva su botón.
            <>
              <span className="nota line-clamp-6 block whitespace-pre-line text-texto-suave" data-resumen-semanal>
                {aviso.detalle}
              </span>
              <span className="nota mt-1 inline-flex min-h-8 items-center rounded-md border border-borde px-2 font-semibold text-accion">
                {AVISO_SEMANAL.ver}
              </span>
            </>
          ) : (
            <span title={aviso.detalle} className={cn('nota line-clamp-2 break-words', extra?.detalleDestacado ? 'font-semibold text-texto' : 'text-texto-suave')}>{aviso.detalle}</span>
          )}
          <span className="nota block text-texto-suave">{horaRelativa(aviso.fecha, ahora)}</span>
        </span>
        {aviso.noLeido && (
          <span className="mt-2 size-2.5 shrink-0 rounded-full bg-accion">
            <span className="sr-only">{AVISOS.sinLeer}</span>
          </span>
        )}
      </Link>
      {aviso.accion && (
        // AY2/AY3: la acción es un link aparte, debajo de la fila (no se anida un link en otro).
        <div className="pb-3 pl-16 pr-4">
          {aviso.accion.externa ? (
            <EnlaceExterno href={aviso.accion.href} onClick={onNavegar} className="nota inline-flex min-h-11 items-center rounded-md border border-borde px-3 font-semibold text-accion hover:bg-superficie-suave focus-visible:bg-superficie-suave" data-accion-aviso>
              {aviso.accion.etiqueta}
            </EnlaceExterno>
          ) : (
            <a href={aviso.accion.href} onClick={onNavegar} className="nota inline-flex min-h-11 items-center rounded-md border border-borde px-3 font-semibold text-accion hover:bg-superficie-suave focus-visible:bg-superficie-suave" data-accion-aviso>
              {aviso.accion.etiqueta}
            </a>
          )}
        </div>
      )}
      </div>
    </motion.li>
  )
}
