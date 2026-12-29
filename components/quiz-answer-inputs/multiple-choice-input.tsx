'use client'

import { useState, type KeyboardEvent } from 'react'
import { Check, X } from 'lucide-react'
import { ATRIBUTO_DE_OPCION } from '@/components/quiz-atajos'
import { useComaDecimal } from '@/components/notacion-decimal'
import { formulaATexto } from '@/lib/formula-a-texto'
import { textoLegible } from '@/lib/formula-legible'
import { llevaFormula } from './con-formulas'
import { moverEnOpciones } from '@/lib/atajos-cuestionario'
import { ETIQUETAS_ACCESIBLES, ATAJOS, TEXTOS_SUELTOS } from '@/lib/textos'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { cn } from '@/lib/utils'
import type { MultipleChoiceQuestion } from '@/lib/types'

/** El `aria-label` de una opción, o `undefined` si el contenido ya alcanza como nombre. */
function etiquetaDeOpcion(letra: string, opcion: string, estado: string, decimales: (t: string) => string): string | undefined {
  const conFormula = llevaFormula(opcion)
  if (!conFormula && !estado) return undefined
  // Lo que la lectura aproximada deja con «$» («$100$», «$ x+1 $») se dice con el texto legible.
  const dicho = conFormula ? formulaATexto(opcion) : decimales(opcion)
  return `${letra}. ${conFormula && dicho.includes('$') ? textoLegible(opcion, decimales) : dicho}${estado}`.replace('. (', ' (')
}

interface MultipleChoiceInputProps {
  question: MultipleChoiceQuestion
  selected: number | null
  submitted: boolean
  onSelect: (index: number) => void
  /** Teacher preview inline editor — when set, options render as text inputs instead. */
  editing?: boolean
  editedOptions?: string[]
  editedCorrectAnswer?: number
  onEditOption?: (index: number, value: string) => void
  onEditCorrectAnswer?: (index: number) => void
  disabled?: boolean
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}

export function MultipleChoiceInput({
  question,
  selected,
  submitted,
  onSelect,
  editing = false,
  editedOptions,
  editedCorrectAnswer,
  onEditOption,
  onEditCorrectAnswer,
  disabled = false,
  sinCorregir = false,
}: MultipleChoiceInputProps) {
  // L2: radiogroup con roving tabindex (patrón WAI-ARIA): un solo Tab entra al
  // grupo, ↑/↓ mueven el foco entre opciones y Espacio elige la enfocada.
  const comaDecimal = useComaDecimal()
  const [enfocada, setEnfocada] = useState<number | null>(null)
  const activa = enfocada ?? selected ?? 0

  function alPresionar(evento: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return
    evento.preventDefault()
    evento.stopPropagation()
    const siguiente = moverEnOpciones(index, evento.key === 'ArrowDown' ? 1 : -1, question.options.length)
    const grupo = evento.currentTarget.parentElement
    grupo?.querySelectorAll<HTMLElement>(`[${ATRIBUTO_DE_OPCION}]`)[siguiente]?.focus()
  }

  return (
    <div className="space-y-3" role={editing ? undefined : 'radiogroup'} aria-label={editing ? undefined : ATAJOS.opciones}>
      {question.options.map((option, index) => {
        const isSelected = selected === index
        const isCorrectAnswer = question.correctAnswer === index
        const showCorrect = submitted && !sinCorregir && isCorrectAnswer
        const showIncorrect = submitted && !sinCorregir && isSelected && !isCorrectAnswer
        const enviadaSinCorregir = sinCorregir && isSelected
        const optionValue = editing ? (editedOptions?.[index] ?? option) : option
        const isDraftCorrect = editing && (editedCorrectAnswer ?? question.correctAnswer) === index
        const letter = String.fromCharCode(65 + index)

        const containerClass = cn(
          'w-full text-left p-4 rounded-lg border-2 transition-all duration-200',
          'touch-manipulation bg-superficie-tarjeta/80',
          showIncorrect && '',
          editing && (isDraftCorrect
            ? 'border-logrado bg-logrado-fondo'
            : 'border-borde'),
          !editing && disabled && 'border-borde opacity-95 cursor-default',
          !editing && !disabled && !submitted && !isSelected && 'border-borde hover:border-accion/50 active:scale-[0.98]',
          !editing && !disabled && !submitted && isSelected && 'border-accion bg-superficie-suave',
          !editing && showCorrect && 'border-logrado bg-logrado-fondo border-4',
          !editing && showIncorrect && 'border-flojo bg-flojo/10 border-4',
          !editing && !disabled && submitted && !showCorrect && !showIncorrect && !enviadaSinCorregir && 'border-borde opacity-40',
          !editing && enviadaSinCorregir && 'border-accion bg-superficie-suave border-4'
        )

        const badgeClass = cn(
          'size-12 rounded-lg flex items-center justify-center shrink-0 cuerpo-l font-bold transition-all border-2',
          !editing && !submitted && !isSelected && 'bg-superficie-base text-texto-suave border-transparent',
          !editing && !submitted && isSelected && 'bg-accion text-texto-sobre-accion border-accion',
          !editing && showCorrect && 'bg-logrado text-texto-sobre-accion border-logrado',
          !editing && showIncorrect && 'bg-flojo text-texto-sobre-accion border-flojo',
          !editing && enviadaSinCorregir && 'bg-accion text-texto-sobre-accion border-accion',
          editing && (isDraftCorrect
            ? 'bg-logrado text-texto-sobre-accion border-logrado'
            : 'bg-superficie-base text-texto-suave border-transparent hover:border-logrado/50')
        )

        const badgeContent = submitted && !editing
          ? (showCorrect ? <Check className="w-6 h-6" strokeWidth={3} />
            : showIncorrect ? <X className="w-6 h-6" strokeWidth={3} />
            : letter)
          : isDraftCorrect
            ? <Check className="w-6 h-6" strokeWidth={3} />
            : letter

        // While editing, the row must not be a <button> — it holds a text input
        // and a second button for picking the correct option.
        if (editing) {
          return (
            <div key={index} className={containerClass}>
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => onEditCorrectAnswer?.(index)}
                  className={badgeClass}
                  aria-pressed={isDraftCorrect}
                  aria-label={ETIQUETAS_ACCESIBLES.opcion.marcarCorrecta(letter)}
                  title={TEXTOS_SUELTOS.marcarComoCorrecta}
                >
                  {badgeContent}
                </button>
                <span className="flex-1 min-w-0 pt-2.5">
                  <input autoComplete="off"
                    value={optionValue}
                    onChange={(event) => onEditOption?.(index, event.target.value)}
                    className="h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-2 cuerpo-s text-texto"
                    aria-label={ETIQUETAS_ACCESIBLES.opcion.texto(letter)}
                  />
                </span>
              </div>
            </div>
          )
        }

        return (
          <button
            key={index}
            type="button"
            role="radio"
            aria-checked={isSelected}
            // KaTeX deja partes ocultas al lector: con fórmula, el nombre sale del texto plano (axe button-name). Con la respuesta enviada, también el estado (antes lo decían los íconos).
            aria-label={etiquetaDeOpcion(letter, optionValue, showCorrect ? ' (correcta)' : showIncorrect ? ' (tu respuesta, incorrecta)' : enviadaSinCorregir ? ` ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` : '', comaDecimal)}
            tabIndex={index === activa ? 0 : -1}
            {...{ [ATRIBUTO_DE_OPCION]: index }}
            onFocus={() => setEnfocada(index)}
            onKeyDown={(evento) => alPresionar(evento, index)}
            onClick={() => onSelect(index)}
            disabled={submitted || disabled}
            className={containerClass}
          >
            <div className="flex items-start gap-3">
              <div className={badgeClass}>{badgeContent}</div>
              {/* No overflow-x-auto here: option text wraps, and LaTeXRenderer
                  already owns the horizontal overflow of its own fragments. */}
              <span className="flex-1 min-w-0 pt-2.5 font-semibold cuerpo-l break-words max-w-full">
                <span aria-hidden={llevaFormula(optionValue) || undefined}>
                  <LaTeXRenderer content={optionValue} className="text-texto" />
                </span>
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}
