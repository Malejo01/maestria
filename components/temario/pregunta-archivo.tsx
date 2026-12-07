'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { FileUp, ListChecks } from 'lucide-react'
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
}: {
  /** `false` cuando ya se sabe que el nivel y el año no tienen plan oficial cargado. */
  hayPlanOficial: boolean
  onSi: () => void
  onNo: () => void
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
        <Boton variante="secundario" ancho className="min-h-14 justify-start whitespace-normal text-left" onClick={onNo}>
          <ListChecks aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.no}
        </Boton>
        {!hayPlanOficial && <p className="nota text-texto-suave">{T.noSinPlan}</p>}
      </div>
    </Superficie>
  )
}

/** Desde cualquiera de los dos caminos: volver a la pregunta o pasar al otro. */
export function CambiarDeCamino({
  otro,
  onOtro,
  onVolver,
}: {
  otro: string
  onOtro: () => void
  onVolver: () => void
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Boton variante="secundario" className="w-full sm:w-auto" onClick={onVolver}>
        {T.volver}
      </Boton>
      <Boton variante="secundario" className="w-full sm:w-auto" onClick={onOtro}>
        {otro}
      </Boton>
    </div>
  )
}

/**
 * El plan oficial dentro del camino «No, elegir del plan oficial»: con el foco
 * en su primer control y las salidas (volver a la pregunta, subir un archivo).
 * Fuera de ese camino deja pasar a su hijo tal cual.
 */
export function PlanConCambio({
  visible,
  otro,
  onOtro,
  onVolver,
  children,
}: {
  visible: boolean
  otro: string
  onOtro: () => void
  onVolver: () => void
  children: ReactNode
}) {
  if (!visible) return <>{children}</>
  return (
    <EnfocarAlMontar key="plan">
      <div className="flex flex-col gap-3">
        {children}
        <CambiarDeCamino otro={otro} onOtro={onOtro} onVolver={onVolver} />
      </div>
    </EnfocarAlMontar>
  )
}
