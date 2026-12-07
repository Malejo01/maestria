'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { FileUp, ListChecks, PenLine } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { WIZARD_TEMARIO } from '@/lib/textos'
import { Superficie } from './temario-ui'

const T = WIZARD_TEMARIO.pregunta

const FOCALIZABLES =
  'input:not([disabled]):not([type="hidden"]), button:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

/**
 * Al aparecer un camino, el foco va a su primer control: quien eligió con el
 * teclado o con un lector de pantalla no queda parado en un botón que ya no está.
 */
export function EnfocarAlMontar({ children }: { children: ReactNode }) {
  const contenedor = useRef<HTMLDivElement>(null)
  const sinMovimiento = useReducedMotion()

  useEffect(() => {
    contenedor.current?.querySelector<HTMLElement>(FOCALIZABLES)?.focus({ preventScroll: false })
  }, [])

  return (
    <motion.div
      ref={contenedor}
      initial={{ opacity: 0, y: sinMovimiento ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

/** AS4 · «¿Tenés tu programa en un archivo?»: dos botones grandes, ancho completo en el celular. */
export function PreguntaArchivo({
  hayPlanOficial,
  onSi,
  onNo,
  onEscribir,
}: {
  /** `false` cuando ya se sabe que el nivel y el año no tienen plan oficial cargado. */
  hayPlanOficial: boolean
  onSi: () => void
  onNo: () => void
  /** Escribir los temas a mano: link chico con plan oficial, segunda opción sin él. */
  onEscribir: () => void
}) {
  return (
    <Superficie>
      <h3 className="cuerpo-l text-texto">{T.titulo}</h3>
      <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      <div className="flex flex-col gap-2">
        <Boton ancho className="min-h-14 justify-start whitespace-normal text-left" onClick={onSi}>
          <FileUp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.si}
        </Boton>
        {hayPlanOficial ? (
          <>
            <Boton variante="secundario" ancho className="min-h-14 justify-start whitespace-normal text-left" onClick={onNo}>
              <ListChecks aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {T.no}
            </Boton>
            <button
              type="button"
              onClick={onEscribir}
              className="nota inline-flex min-h-11 items-center self-start rounded-sm text-texto-suave underline underline-offset-2 hover:text-texto"
            >
              {T.escribirAMano}
            </button>
          </>
        ) : (
          <>
            <Boton variante="secundario" ancho className="min-h-14 justify-start whitespace-normal text-left" onClick={onEscribir}>
              <PenLine aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {T.noSinPlanBoton}
            </Boton>
            <p className="nota text-texto-suave">{T.noSinPlan}</p>
          </>
        )}
      </div>
    </Superficie>
  )
}

/** Desde cualquiera de los dos caminos: una sola línea para pasar al otro (AS8b), arriba de todo. */
export function CambiarDeCamino({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cuerpo-s inline-flex min-h-11 items-center self-start rounded-sm font-semibold text-texto underline underline-offset-2 hover:text-accion"
    >
      {texto}
    </button>
  )
}

/**
 * El plan oficial dentro del camino «No, elegir del plan oficial»: con el foco
 * en su primer control y las salidas (volver a la pregunta, subir un archivo).
 * Fuera de ese camino deja pasar a su hijo tal cual. La salida va arriba de la lista.
 */
export function PlanConCambio({
  visible,
  texto,
  onCambiar,
  children,
}: {
  visible: boolean
  texto: string
  onCambiar: () => void
  children: ReactNode
}) {
  if (!visible) return <>{children}</>
  return (
    <EnfocarAlMontar key="plan">
      <div className="flex flex-col gap-1">
        <CambiarDeCamino texto={texto} onClick={onCambiar} />
        {children}
      </div>
    </EnfocarAlMontar>
  )
}
