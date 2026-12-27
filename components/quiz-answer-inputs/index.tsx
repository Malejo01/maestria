'use client'

import { useEffect } from 'react'
import type { CalculatedQuestion, NumericQuestion, Question } from '@/lib/types'
import { captureClientInvariant } from '@/lib/observability'
import { MultipleChoiceInput } from './multiple-choice-input'
import { ShortAnswerInput } from './short-answer-input'
import { TrueFalseInput } from './true-false-input'
import { CorreccionNumerica, NumericInput } from './numeric-input'
import { MultipleResponseInput } from './multiple-response-input'
import { MatchingInput } from './matching-input'
import { OrderingInput } from './ordering-input'
import { GapsInput } from './gaps-input'
import { MissingWordInput } from './missing-word-input'
import { EssayInput } from './essay-input'
import { margenAbsoluto } from '@/lib/calculada'
import { TEXTOS_SUELTOS } from '@/lib/textos'
import { cantidadDeHuecos, ordenInicial } from '@/lib/tipos-moodle'

export type AnswerSelection =
  | { type: 'multiple_choice'; value: number | null }
  | { type: 'short_answer'; value: string }
  | { type: 'true_false'; value: boolean | null }
  // `texto`: lo que escribió (K2: `6/8` no es `3/4` si pide la irreducible).
  | { type: 'numeric'; value: number | null; texto?: string }
  // F2: los índices marcados.
  | { type: 'multiple_response'; value: number[] }
  // F3: lo elegido para cada elemento de la izquierda.
  | { type: 'matching'; value: (string | null)[] }
  // F4: los índices de los elementos, en el orden en que están.
  | { type: 'ordering'; value: number[] }
  // F5: lo puesto en cada hueco (índice en `choices`).
  | { type: 'gapselect' | 'ddwtos'; value: (number | null)[] }
  // F6: la opción elegida.
  | { type: 'missing_word'; value: number | null }
  // F7: el número (y el texto) que escribió.
  | { type: 'calculated'; value: number | null; texto?: string }
  // W5: el texto del ensayo.
  | { type: 'essay'; value: string }

export function emptySelectionFor(question: Question): AnswerSelection {
  switch (question.type) {
    case 'multiple_choice':
      return { type: 'multiple_choice', value: null }
    case 'short_answer':
      return { type: 'short_answer', value: '' }
    case 'true_false':
      return { type: 'true_false', value: null }
    case 'numeric':
      return { type: 'numeric', value: null }
    case 'multiple_response':
      return { type: 'multiple_response', value: [] }
    case 'matching':
      return { type: 'matching', value: question.pairs.map(() => null) }
    case 'ordering':
      return { type: 'ordering', value: ordenInicial(question) }
    case 'gapselect':
    case 'ddwtos':
      return { type: question.type, value: Array.from({ length: cantidadDeHuecos(question.text) }, () => null) }
    case 'missing_word':
      return { type: 'missing_word', value: null }
    case 'calculated':
      return { type: 'calculated', value: null }
    case 'essay':
      return { type: 'essay', value: '' }
  }
}

interface AnswerInputProps {
  question: Question
  selection: AnswerSelection
  submitted: boolean
  onChange: (selection: AnswerSelection) => void
  isCorrect?: boolean | null
  disabled?: boolean
  /** Teacher preview inline editor (multiple_choice only, see quiz-engine.tsx). */
  editing?: boolean
  editedOptions?: string[]
  editedCorrectAnswer?: number
  onEditOption?: (index: number, value: string) => void
  onEditCorrectAnswer?: (index: number) => void
  /** BX4: la materia del cuestionario, para saber si ofrece los símbolos matemáticos. */
  materia?: string
  /** EQD7.1: la correcta de una numérica la dibuja quien llama (`CorreccionDeNumero`). */
  correccionAparte?: boolean
}

export function AnswerInput({
  question,
  selection,
  submitted,
  onChange,
  isCorrect,
  disabled,
  editing,
  editedOptions,
  editedCorrectAnswer,
  onEditOption,
  onEditCorrectAnswer,
  materia,
  correccionAparte,
}: AnswerInputProps) {
  // EQC7.1: en una tarea el navegador no tiene la clave; si no se pudo corregir, ningún tipo puede marcar nada como bien ni mal.
  const sinCorregir = submitted && isCorrect === null
  if (question.type === 'multiple_choice' && selection.type === 'multiple_choice') {
    return (
      <MultipleChoiceInput sinCorregir={sinCorregir}
        question={question}
        selected={selection.value}
        submitted={submitted}
        disabled={disabled}
        editing={editing}
        editedOptions={editedOptions}
        editedCorrectAnswer={editedCorrectAnswer}
        onEditOption={onEditOption}
        onEditCorrectAnswer={onEditCorrectAnswer}
        onSelect={(value) => onChange({ type: 'multiple_choice', value })}
      />
    )
  }

  if (question.type === 'true_false' && selection.type === 'true_false') {
    return (
      <TrueFalseInput sinCorregir={sinCorregir}
        question={question}
        selected={selection.value}
        submitted={submitted}
        disabled={disabled}
        onSelect={(value) => onChange({ type: 'true_false', value })}
      />
    )
  }

  if (question.type === 'numeric' && selection.type === 'numeric') {
    return (
      <NumericInput correccionAparte={correccionAparte}
        question={question}
        value={selection.value}
        submitted={submitted}
        disabled={disabled}
        isCorrect={isCorrect}
        onChange={(value, texto) => onChange({ type: 'numeric', value, texto })}
      />
    )
  }

  if (question.type === 'multiple_response' && selection.type === 'multiple_response') {
    return (
      <MultipleResponseInput sinCorregir={sinCorregir}
        question={question}
        selected={selection.value}
        submitted={submitted}
        disabled={disabled}
        onChange={(value) => onChange({ type: 'multiple_response', value })}
      />
    )
  }

  if (question.type === 'matching' && selection.type === 'matching') {
    return (
      <MatchingInput sinCorregir={sinCorregir}
        question={question}
        selected={selection.value}
        submitted={submitted}
        disabled={disabled}
        onChange={(value) => onChange({ type: 'matching', value })}
      />
    )
  }

  if (question.type === 'ordering' && selection.type === 'ordering') {
    return (
      <OrderingInput sinCorregir={sinCorregir}
        question={question}
        orden={selection.value}
        submitted={submitted}
        disabled={disabled}
        onChange={(value) => onChange({ type: 'ordering', value })}
      />
    )
  }

  if ((question.type === 'gapselect' || question.type === 'ddwtos') && (selection.type === 'gapselect' || selection.type === 'ddwtos')) {
    return (
      <GapsInput sinCorregir={sinCorregir}
        question={question}
        elegidas={selection.value}
        submitted={submitted}
        disabled={disabled}
        onChange={(value) => onChange({ type: question.type, value })}
      />
    )
  }

  if (question.type === 'missing_word' && selection.type === 'missing_word') {
    return (
      <MissingWordInput sinCorregir={sinCorregir}
        question={question}
        selected={selection.value}
        submitted={submitted}
        disabled={disabled}
        onSelect={(value) => onChange({ type: 'missing_word', value })}
      />
    )
  }

  // F7: la calculada se responde como una numérica (con coma, punto o fracción).
  if (question.type === 'calculated' && selection.type === 'calculated') {
    return (
      <NumericInput correccionAparte={correccionAparte}
        question={comoNumerica(question)}
        value={selection.value}
        submitted={submitted}
        disabled={disabled}
        isCorrect={isCorrect}
        onChange={(value, texto) => onChange({ type: 'calculated', value, texto })}
      />
    )
  }

  if (question.type === 'short_answer' && selection.type === 'short_answer') {
    return (
      <ShortAnswerInput
        materia={materia}
        question={question}
        value={selection.value}
        submitted={submitted}
        disabled={disabled}
        isCorrect={isCorrect}
        avisarAlSalir
        onChange={(value) => onChange({ type: 'short_answer', value })}
      />
    )
  }

  if (question.type === 'essay' && selection.type === 'essay') {
    return (
      <EssayInput sinCorregir={sinCorregir} question={question} value={selection.value} submitted={submitted} disabled={disabled} avisarAlSalir onChange={(value) => onChange({ type: 'essay', value })} />
    )
  }

  return <MismatchedSelection questionType={question.type} selectionType={selection.type} />
}

/** F7: la calculada se responde como una numérica, con su margen en absoluto. */
function comoNumerica(question: CalculatedQuestion): NumericQuestion {
  return { ...question, type: 'numeric', tolerance: margenAbsoluto(question.correctAnswer, question.tolerance) }
}

export function CorreccionDeNumero({ question, selection }: { question: Question; selection: AnswerSelection }) {
  if (question.type !== 'numeric' && question.type !== 'calculated') return null
  if (selection.type !== 'numeric' && selection.type !== 'calculated') return null
  return <CorreccionNumerica question={question.type === 'calculated' ? comoNumerica(question) : question} value={selection.value} texto={selection.texto} />
}

/**
 * Unreachable by construction: QuizEngine remounts this whole subtree per
 * question, so the selection is always the empty one built from the question
 * being rendered. It stays here because the only thing worse than this state
 * existing is it existing quietly — the previous `return null` left the
 * student staring at a statement with no input and left us with nothing in the
 * panel. If a new question type ever lands in `Question` without its branch
 * above, this is what tells us.
 */
function MismatchedSelection({ questionType, selectionType }: { questionType: string; selectionType: string }) {
  useEffect(() => {
    captureClientInvariant(
      new Error(`AnswerInput: la selección "${selectionType}" no corresponde a una pregunta "${questionType}"`),
      { component: 'AnswerInput', expected: questionType, received: selectionType },
    )
  }, [questionType, selectionType])

  return (
    <p className="cuerpo-s text-texto-suave border-2 border-dashed border-borde rounded-lg p-4">
      {TEXTOS_SUELTOS.campoNoSePudoMostrar}
    </p>
  )
}
