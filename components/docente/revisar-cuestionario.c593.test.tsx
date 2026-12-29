// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L47 · C593: 44 px en el editor, el texto de los esqueletos sin latido encima y el pie de la revisión dentro de un landmark. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('framer-motion', async (original) => {
  const real = await original<typeof import('framer-motion')>()
  const { createElement } = await import('react')
  return {
    ...real,
    useReducedMotion: () => false,
    motion: {
      ...real.motion,
      div: ({ animate, transition: _t, initial: _i, ...props }: Record<string, unknown>) =>
        createElement('div', { ...props, 'data-late': animate && 'opacity' in (animate as object) && Array.isArray((animate as { opacity: unknown }).opacity) ? '' : undefined }),
    },
  }
})

import { RevisarCuestionario } from './revisar-cuestionario'
import { EditorDePregunta } from '@/components/teacher-quiz-review'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

afterEach(cleanup)

const base = { id: 'q1', question: '¿Cuánto es 1+1?', explanation: 'x' }
const editor = (question: object) => render(<EditorDePregunta question={{ ...base, ...question } as Question} onChange={() => {}} />)

describe('C593 · el editor a 44 px', () => {
  it.each([
    ['radio', { type: 'multiple_choice', options: ['1', '2'], correctAnswer: 0 }],
    ['checkbox', { type: 'multiple_response', options: ['1', '2'], correctAnswers: [0] }],
    ['radio', { type: 'missing_word', text: 'a ____', options: ['1', '2'], correctAnswer: 0 }],
  ])('cada %s tiene un área de 44 px, sin una etiqueta dentro de otra', (rol, q) => {
    editor(q)
    for (const marca of screen.getAllByRole(rol as 'radio')) {
      expect(marca.parentElement!.tagName).toBe('LABEL')
      expect(marca.parentElement!.className).toContain('size-11')
      expect(marca.parentElement!.parentElement!.closest('label')).toBeNull()
    }
  })

  it('los campos de texto miden al menos 44 px', () => {
    const { container } = editor({ type: 'multiple_choice', options: ['1', '2'], correctAnswer: 0 })
    expect(container.firstElementChild!.className).toContain('[&_input:not([type=radio],[type=checkbox])]:min-h-11')
    expect(container.firstElementChild!.className).toContain('[&_textarea]:min-h-11')
  })

  it('Verdadero y Falso miden 44 px y tocar el rótulo no elige Verdadero', () => {
    const { container } = editor({ type: 'true_false', correctAnswer: false })
    for (const b of screen.getAllByRole('button')) {
      expect(b.className).toContain('min-h-11')
      expect(b.closest('label')).toBeNull()
    }
    expect(container.querySelector('[role="group"]')).not.toBeNull()
  })
})

const revision = (estado: 'generando') =>
  render(
    <RevisarCuestionario
      titulo="Tarea"
      preguntas={[]}
      total={3}
      estado={estado}
      onGuardar={() => {}}
      onReintentar={() => {}}
      onEditar={() => {}}
      onBorrar={() => {}}
      onCompletarFaltantes={() => {}}
      guardando={false}
      onRehacer={() => {}}
      rehaciendo={[]}
    />,
  )

describe('C593 · los esqueletos de «Armando la pregunta N de M…»', () => {
  it('el texto no queda debajo de una opacidad animada; los bloques grises sí laten', () => {
    revision('generando')
    const texto = screen.getByText(T.armando(1, 3))
    expect(texto.closest('[data-late]')).toBeNull()
    expect(document.querySelector('[data-esqueleto] [data-late]')).not.toBeNull()
  })
})

describe('C593 · el pie de la revisión está dentro de un landmark', () => {
  it('es una región con nombre', () => {
    revision('generando')
    expect(screen.getByRole('region', { name: T.pieEtiqueta })).toBe(document.querySelector('[data-pie-de-revision]'))
  })
  it('#detalle-probar va adentro de ese pie', () => {
    const fuente = readFileSync('components/docente/revisar-cuestionario.tsx', 'utf8')
    expect(fuente.indexOf('data-pie-de-revision')).toBeLessThan(fuente.indexOf('id="detalle-probar"'))
  })
})
