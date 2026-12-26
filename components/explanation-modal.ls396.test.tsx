// @vitest-environment jsdom
/**
 * LS396 · El modal de la explicación sabe si está cargando por un estado explícito (`cargando`), no por adivinar con el texto.
 * Con la heurística vieja (`explanation.includes('Cargando')`) estos dos casos fallaban.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ESPERANDO } from '@/lib/textos'

vi.mock('./latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))
vi.mock('./explicacion-markdown', () => ({ ExplicacionMarkdown: ({ content }: { content: string }) => <div data-testid="explicacion">{content}</div> }))

import { ExplanationModal } from './explanation-modal'

const base = { open: true, onClose: () => {}, question: '¿2 + 2?', correctAnswer: '4', userAnswer: '5', allowRevancha: false }

describe('LS396 · ExplanationModal: estado de carga explícito', () => {
  it('con `cargando` activo muestra la espera aunque ya haya un texto de reemplazo', () => {
    render(<ExplanationModal {...base} explanation="Preparando la explicación…" cargando />)
    expect(screen.queryByTestId('explicacion')).toBeNull()
    expect(screen.getByText(ESPERANDO.tutoria, { selector: '[role="status"]' })).toBeTruthy()
    expect(screen.getByText(ESPERANDO.explicacion[0])).toBeTruthy()
  })

  it('con `cargando={false}` muestra la explicación aunque el texto contenga la palabra «Cargando»', () => {
    render(<ExplanationModal {...base} explanation="Cargando una cuenta bancaria, el saldo sube." cargando={false} />)
    expect(screen.getByTestId('explicacion').textContent).toContain('Cargando una cuenta bancaria')
    expect(screen.queryByText(ESPERANDO.tutoria)).toBeNull()
  })

  it('sin la prop, carga solo quien no tiene explicación', () => {
    const { unmount } = render(<ExplanationModal {...base} explanation="" />)
    expect(screen.getByText(ESPERANDO.tutoria, { selector: '[role="status"]' })).toBeTruthy()
    unmount()
    render(<ExplanationModal {...base} explanation="Sumá los dos números." />)
    expect(screen.getByTestId('explicacion').textContent).toBe('Sumá los dos números.')
  })
})
