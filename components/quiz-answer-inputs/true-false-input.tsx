'use client'

import { useState, type KeyboardEvent } from 'react'
import { Check, X } from 'lucide-react'
import { ATRIBUTO_DE_OPCION } from '@/components/quiz-atajos'
import { ATAJOS, ETIQUETAS_ACCESIBLES } from '@/lib/textos'
import { cn } from '@/lib/utils'
import type { TrueFalseQuestion } from '@/lib/types'

interface TrueFalseInputProps {
  question: TrueFalseQuestion
  selected: boolean | null
  submitted: boolean
  onSelect: (value: boolean) => void
  disabled?: boolean
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}

export function TrueFalseInput({ question, selected, submitted, onSelect, disabled = false, sinCorregir = false }: TrueFalseInputProps) {
  const options: { value: boolean; label: string }[] = [
    { value: true, label: 'Verdadero' },
    { value: false, label: 'Falso' },
  ]

  // L2: radiogroup con roving tabindex, como la opción múltiple.
  const [enfocada, setEnfocada] = useState<number | null>(null)
  const activa = enfocada ?? (selected === null ? 0 : selected ? 0 : 1)

  function alPresionar(evento: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowDown', 'ArrowUp'].includes(evento.key)) return
    evento.preventDefault()
    evento.stopPropagation()
    const grupo = evento.currentTarget.parentElement
    grupo?.querySelectorAll<HTMLElement>(`[${ATRIBUTO_DE_OPCION}]`)[1 - index]?.focus()
  }

  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={ATAJOS.opciones}>
      {options.map(({ value, label }, index) => {
        const isSelected = selected === value
        const isCorrectAnswer = question.correctAnswer === value
        const showCorrect = submitted && !sinCorregir && isCorrectAnswer
        const showIncorrect = submitted && !sinCorregir && isSelected && !isCorrectAnswer
        const enviadaSinCorregir = sinCorregir && isSelected

        return (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={showCorrect ? ETIQUETAS_ACCESIBLES.verdaderoFalso.correcta(label) : showIncorrect ? ETIQUETAS_ACCESIBLES.verdaderoFalso.incorrecta(label) : enviadaSinCorregir ? `${label} ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` : undefined}
            tabIndex={index === activa ? 0 : -1}
            {...{ [ATRIBUTO_DE_OPCION]: index }}
            onFocus={() => setEnfocada(index)}
            onKeyDown={(evento) => alPresionar(evento, index)}
            onClick={() => onSelect(value)}
            disabled={submitted || disabled}
            className={cn(
              'flex flex-col items-center justify-center gap-2 p-6 rounded-lg border-2 transition-all duration-200 touch-manipulation bg-superficie-tarjeta/80',
              showIncorrect && '',
              disabled && 'border-borde opacity-95 cursor-default',
              !disabled && !submitted && !isSelected && 'border-borde hover:border-accion/50 active:scale-[0.98]',
              !disabled && !submitted && isSelected && 'border-accion bg-superficie-suave',
              showCorrect && 'border-logrado bg-logrado-fondo border-4',
              showIncorrect && 'border-flojo bg-flojo/10 border-4',
              !disabled && submitted && !showCorrect && !showIncorrect && !enviadaSinCorregir && 'border-borde opacity-40',
              enviadaSinCorregir && 'border-accion bg-superficie-suave border-4'
            )}
          >
            {submitted && (showCorrect || showIncorrect) && (
              showCorrect
                ? <Check className="w-6 h-6 text-logrado" strokeWidth={3} />
                : <X className="w-6 h-6 text-flojo" strokeWidth={3} />
            )}
            <span className="cuerpo-l font-bold text-texto">{label}</span>
          </button>
        )
      })}
    </div>
  )
}
