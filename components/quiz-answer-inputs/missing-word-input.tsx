'use client'

import { LaTeXRenderer } from '@/components/latex-renderer'
import { conFormulas } from './con-formulas'
import { partesDelTexto } from '@/lib/tipos-moodle'
import { cn } from '@/lib/utils'
import type { MissingWordQuestion, MultipleChoiceQuestion } from '@/lib/types'
import { MultipleChoiceInput } from './multiple-choice-input'

/**
 * Ronda T · F6 — La palabra faltante (en Moodle, el "missing word" de GIFT):
 * una oración con un hueco y las opciones debajo, como una opción múltiple.
 * Lo elegido aparece en el hueco, así se lee la oración completa.
 */
export function MissingWordInput({
  question,
  selected,
  submitted,
  disabled = false,
  onSelect,
  sinCorregir = false,
}: {
  question: MissingWordQuestion
  selected: number | null
  submitted: boolean
  disabled?: boolean
  onSelect: (index: number) => void
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}) {
  const comoOpcionMultiple: MultipleChoiceQuestion = { ...question, type: 'multiple_choice' }
  const bien = submitted && selected === question.correctAnswer
  return (
    <div className="space-y-4">
      <p className="rounded-lg border-2 border-borde bg-superficie-tarjeta/80 p-4 cuerpo-l font-normal leading-9 text-texto" data-oracion-con-hueco>
        {partesDelTexto(question.text).map((parte, i) =>
          parte.tipo === 'texto' ? (
            <LaTeXRenderer key={i} content={parte.texto} className="!inline" />
          ) : (
            <span
              key={i}
              className={cn(
                'mx-1 inline-block min-w-20 border-b-2 px-1 text-center font-semibold',
                selected === null ? 'border-borde-control text-texto-suave' : 'border-accion text-texto',
                submitted && !sinCorregir && (bien ? 'border-logrado text-logrado' : 'border-flojo text-flojo'),
              )}
            >
              {selected === null ? ' ' : conFormulas(question.options[selected])}
            </span>
          ),
        )}
      </p>
      <MultipleChoiceInput question={comoOpcionMultiple} selected={selected} submitted={submitted} disabled={disabled} onSelect={onSelect} sinCorregir={sinCorregir} />
    </div>
  )
}
