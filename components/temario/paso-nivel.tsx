'use client'

import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Campo, Etiqueta } from '@/components/sistema/campo'
import { Cargando } from '@/components/sistema/cargando'
import { Opcion } from '@/components/sistema/opcion'
import { NIVEL_OPTIONS } from '@/lib/nivel-options'
import { WIZARD_TEMARIO } from '@/lib/textos'
import type { Nivel } from '@/lib/types'

const T = WIZARD_TEMARIO.nivel

/** Paso «Nivel y año». */
export function PasoNivel({
  nivel,
  grado,
  grades,
  isLoadingGrades,
  leidoDelArchivo,
  onElegirNivel,
  onElegirGrado,
  onEscribirGrado,
}: {
  nivel: Nivel | null
  grado: string
  grades: string[]
  isLoadingGrades: boolean
  /** Nivel y año vinieron del archivo: se avisa que hay que confirmarlos. */
  leidoDelArchivo: boolean
  onElegirNivel: (nivel: Nivel) => void
  onElegirGrado: (grado: string) => void
  onEscribirGrado: (grado: string) => void
}) {
  const sinMovimiento = useReducedMotion()
  const anioRef = useRef<HTMLDivElement>(null)
  // BM2f: al elegir el nivel, el campo del año (que aparece debajo de las tarjetas) queda a la vista: en el celular
  // quedaba bajo el pliegue. Sólo tras un clic en una tarjeta, no al abrir con un nivel ya leído.
  const alElegirNivel = useRef(false)
  useEffect(() => {
    if (!nivel || !alElegirNivel.current) return
    alElegirNivel.current = false
    anioRef.current?.scrollIntoView?.({ block: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [nivel, sinMovimiento])

  return (
    <div className="flex flex-col gap-5">
      {leidoDelArchivo && (
        <p className="cuerpo-s rounded-lg border border-accion-tenue-borde bg-accion-tenue p-3 text-texto">
          {WIZARD_TEMARIO.leidoDelArchivo}
        </p>
      )}

      <div role="group" aria-labelledby="wizard-nivel" className="flex flex-col gap-2">
        <Etiqueta id="wizard-nivel">{T.etiqueta}</Etiqueta>
        <div className="grid gap-3 sm:grid-cols-3">
          {NIVEL_OPTIONS.map((option) => {
            const Icon = option.Icon
            return (
              <Opcion
                key={option.value}
                forma="tarjeta"
                activa={nivel === option.value}
                onClick={() => {
                  alElegirNivel.current = true
                  onElegirNivel(option.value)
                }}
                // BM2f: compacta, en una fila de ícono + texto (tres tarjetas altas empujaban el año bajo el pliegue).
                className="flex-row items-center gap-3 p-3"
              >
                <span
                  aria-hidden="true"
                  className={`flex size-10 shrink-0 items-center justify-center rounded-md ${option.color} text-texto-sobre-accion`}
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="cuerpo block">{option.label}</span>
                  <span className="nota block text-texto-suave">{option.sub}</span>
                </span>
              </Opcion>
            )
          })}
        </div>
      </div>

      {nivel && (
        <div ref={anioRef} role="group" aria-labelledby="wizard-grado-etiqueta" className="flex scroll-mt-2 flex-col gap-3">
          <Etiqueta id="wizard-grado-etiqueta">{T.anio}</Etiqueta>

          {isLoadingGrades && (
            <p role="status" className="cuerpo-s flex items-center gap-2 text-texto-suave">
              <Cargando /> {T.buscandoAnios(nivel)}
            </p>
          )}

          {!isLoadingGrades && grades.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {grades.map((option) => (
                <Opcion key={option} activa={grado === option} onClick={() => onElegirGrado(option)}>
                  {option}
                </Opcion>
              ))}
            </div>
          )}

          {!isLoadingGrades && grades.length === 0 && <p className="cuerpo-s text-texto-suave">{T.sinAnios}</p>}

          <Campo autoComplete="off"
            id="wizard-grado"
            etiqueta={grades.length > 0 ? T.escribirlo : T.escribirloSolo}
            placeholder={T.ejemploAnio}
            value={grado}
            onChange={(event) => onEscribirGrado(event.target.value)}
            className="max-w-xs"
          />
        </div>
      )}
    </div>
  )
}
