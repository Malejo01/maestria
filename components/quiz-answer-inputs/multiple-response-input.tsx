'use client'

import { conNombre, llevaFormula } from './con-formulas'
import { textosLegibles } from '@/lib/formula-legible'
import { useComaDecimal } from '@/components/notacion-decimal'
import { Check, X } from 'lucide-react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { cn } from '@/lib/utils'
import type { MultipleResponseQuestion } from '@/lib/types'
import { ETIQUETAS_ACCESIBLES, TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'

/**
 * Ronda T · F2 — Opción múltiple con varias correctas: casillas, se marcan
 * todas las que correspondan. Al enviar se ve cada opción: la correcta
 * marcada, la correcta que faltó y la marcada que sobraba.
 */
export function MultipleResponseInput({
  question,
  selected,
  submitted,
  disabled = false,
  onChange,
  sinCorregir = false,
}: {
  question: MultipleResponseQuestion
  selected: number[]
  submitted: boolean
  disabled?: boolean
  onChange: (value: number[]) => void
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}) {
  const decimales = useComaDecimal()
  const correctas = new Set(question.correctAnswers)
  const elegidas = new Set(selected)

  function alternar(i: number) {
    const nuevo = new Set(elegidas)
    if (nuevo.has(i)) nuevo.delete(i)
    else nuevo.add(i)
    onChange([...nuevo].sort((a, b) => a - b))
  }

  return (
    <div className="space-y-3">
      <p className="cuerpo-s font-semibold text-texto-suave">{T.variasCorrectas.consigna}</p>
      <div className="space-y-3" role="group" aria-label={T.variasCorrectas.grupo}>
        {question.options.map((opcion, i) => {
          const marcada = elegidas.has(i)
          const esCorrecta = correctas.has(i)
          const corregida = submitted && !sinCorregir
          const bien = corregida && esCorrecta && marcada
          const falto = corregida && esCorrecta && !marcada
          const sobro = corregida && !esCorrecta && marcada
          return (
            <button
              key={i}
              type="button"
              role="checkbox"
              aria-checked={marcada}
              disabled={submitted || disabled}
              onClick={() => alternar(i)}
              data-opcion-varias={i}
              className={cn(
                'w-full touch-manipulation rounded-lg border-2 bg-superficie-tarjeta/80 p-4 text-left transition-colors',
                !submitted && !marcada && 'border-borde hover:border-accion',
                !submitted && marcada && 'border-accion bg-accion-tenue',
                bien && 'border-4 border-logrado bg-logrado-fondo',
                falto && 'border-4 border-dashed border-logrado',
                sobro && 'border-4 border-flojo bg-flojo/10',
                corregida && !esCorrecta && !marcada && 'border-borde opacity-40',
                sinCorregir && marcada && 'border-4 border-accion bg-accion-tenue',
                sinCorregir && !marcada && 'border-borde opacity-40',
              )}
            >
              <span className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-md border-2',
                    marcada ? 'border-accion bg-accion text-texto-sobre-accion' : 'border-borde-control bg-superficie-tarjeta',
                    bien && 'border-logrado bg-logrado',
                    sobro && 'border-flojo bg-flojo',
                  )}
                >
                  {sobro ? <X className="size-5" strokeWidth={TRAZO_ICONO} /> : marcada ? <Check className="size-5" strokeWidth={TRAZO_ICONO} /> : null}
                </span>
                <span className="min-w-0 max-w-full flex-1 break-words pt-0.5 cuerpo-l font-semibold">
                  {llevaFormula(opcion) ? conNombre(opcion, textosLegibles(question.options, decimales)[i]) : <LaTeXRenderer content={opcion} className="text-texto" />}
                  {sinCorregir && marcada && <span className="sr-only"> {ETIQUETAS_ACCESIBLES.correccion.sinCorregir}</span>}
                  {bien && <span className="sr-only"> {ETIQUETAS_ACCESIBLES.correccion.correcta}</span>}
                  {sobro && <span className="sr-only"> {ETIQUETAS_ACCESIBLES.correccion.sobraba}</span>}
                  {falto && <span className="nota mt-1 block text-logrado">{T.variasCorrectas.falto}</span>}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
