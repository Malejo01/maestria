// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { AnswerInput, type AnswerSelection } from '.'
import { ETIQUETAS_ACCESIBLES } from '@/lib/textos'
import type { Question } from '@/lib/types'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))

afterEach(cleanup)

/**
 * EQC7.1 · Sin corregir no es incorrecta. En una tarea el navegador no tiene la respuesta: si no se pudo corregir, lo enviado se ve
 * elegido y nada más. Cada tipo, con `isCorrect` nulo (sin la clave, como en una tarea, y con ella) y con `false`.
 */
const base = { id: 'q', topic: 't', topicName: 't', question: '¿?', explanation: '' }
const casos: [string, Record<string, unknown>, Record<string, unknown>, AnswerSelection][] = [
  ['multiple_choice', { options: ['uno', 'dos'] }, { correctAnswer: 1 }, { type: 'multiple_choice', value: 0 }],
  ['true_false', {}, { correctAnswer: false }, { type: 'true_false', value: true }],
  ['numeric', {}, { correctAnswer: 4 }, { type: 'numeric', value: 3 }],
  ['calculated', {}, { correctAnswer: 4, tolerance: 0 }, { type: 'calculated', value: 3 }],
  ['short_answer', {}, { acceptedAnswers: ['sí'] }, { type: 'short_answer', value: 'no' }],
  ['essay', { rubrica: [] }, {}, { type: 'essay', value: 'mi texto' }],
  ['multiple_response', { options: ['uno', 'dos', 'tres'] }, { correctAnswers: [1, 2] }, { type: 'multiple_response', value: [0] }],
  ['matching', { pairs: [{ left: 'A', right: '' }, { left: 'B', right: '' }], distractors: ['x', 'y'] }, { pairs: [{ left: 'A', right: 'y' }, { left: 'B', right: 'x' }] }, { type: 'matching', value: ['x', 'y'] }],
  ['ordering', { items: ['b', 'a'] }, {}, { type: 'ordering', value: [1, 0] }],
  ['gapselect', { text: 'Va [[1]] y [[2]].', choices: ['sol', 'mar'] }, {}, { type: 'gapselect', value: [1, 0] }],
  ['ddwtos', { text: 'Va [[1]] y [[2]].', choices: ['sol', 'mar'] }, {}, { type: 'ddwtos', value: [1, 0] }],
  ['missing_word', { text: 'Falta [[1]].', options: ['uno', 'dos'] }, { correctAnswer: 1 }, { type: 'missing_word', value: 0 }],
]

function dibujar(tipo: string, propios: Record<string, unknown>, selection: AnswerSelection, isCorrect: boolean | null) {
  const question = { ...base, type: tipo, ...propios } as unknown as Question
  return render(<AnswerInput question={question} selection={selection} submitted isCorrect={isCorrect} onChange={() => {}} />).container
}
const nombres = (raiz: HTMLElement) =>
  [...raiz.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' | ') + ' | ' + [...raiz.querySelectorAll('.sr-only')].map((e) => e.textContent).join(' | ')
const clases = (raiz: HTMLElement) => [...raiz.querySelectorAll('*')].map((e) => e.getAttribute('class') ?? '').join(' ')
const SIN_CORREGIR = ETIQUETAS_ACCESIBLES.correccion.sinCorregir

describe('EQC7.1 · enviada y sin corregir', () => {
  describe.each(casos)('%s', (tipo, propios, clave, selection) => {
    it.each([
      ['sin la clave', propios],
      ['con la clave', { ...propios, ...clave }],
    ])('isCorrect nulo (%s): elegida, sin cruz ni colores ni marca de correcta, y lo dice', (_, datos) => {
      const raiz = dibujar(tipo, datos, selection, null)
      expect(SIN_CORREGIR).toBe('(tu respuesta, sin corregir)')
      expect(nombres(raiz)).toContain(SIN_CORREGIR)
      expect(nombres(raiz)).not.toMatch(/incorrect|\(correcta\)|\(bien\)|no era correcta/)
      expect(clases(raiz)).not.toMatch(/(border|bg|text)-(flojo|logrado)(?!\/)/)
      expect(raiz.querySelector('.lucide-x')).toBeNull()
      // En «varias correctas» el tilde es la marca de la casilla, la misma de antes de enviar.
      if (tipo !== 'multiple_response') expect(raiz.querySelector('.lucide-check')).toBeNull()
      expect(raiz.textContent).not.toMatch(/Respuesta correcta|La correcta|Era correcta|En el lugar|en orden/i)
    })

    it('isCorrect false: corregida como mal se sigue viendo mal', () => {
      const orden = tipo === 'ordering' ? { items: ['a', 'b'] } : {}
      const raiz = dibujar(tipo, { ...propios, ...clave, ...orden }, selection, false)
      expect(nombres(raiz)).not.toContain(SIN_CORREGIR)
      // El ensayo no se corrige acá: nunca se marca.
      if (tipo !== 'essay') expect(clases(raiz)).toMatch(/border-flojo/)
    })
  })
})
