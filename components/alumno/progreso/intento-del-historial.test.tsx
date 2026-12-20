// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { IntentoDelHistorial } from './intento-del-historial'
import type { QuizAttempt } from '@/lib/types'

afterEach(cleanup)

const Icono = () => <svg />
const base: QuizAttempt = { id: '1', subject: 'Didáctica', mode: 'practico', topics: [], total_questions: 10, correct_answers: 7, score: 7, completed_at: '2026-12-01' }
const dibujar = (intento: QuizAttempt) =>
  render(
    <ul>
      <IntentoDelHistorial intento={intento} Icono={Icono} fecha="1/12" abierto={false} alAlternar={() => {}}>
        <div />
      </IntentoDelHistorial>
    </ul>,
  )

describe('BJ7 · el historial y la nota de «Me preparo solo»', () => {
  it('un intento común muestra su nota y si aprobó', () => {
    const { container } = dibujar(base)
    expect(container.textContent).toMatch(/7/)
    expect(container.textContent).toMatch(/Aprobado/i)
  })

  it('BX5 · una tarea con 5 dice «Para repasar» y «Se aprueba con 6», sin «Desaprobado»', () => {
    const { container } = dibujar({ ...base, score: 5, correct_answers: 5 })
    expect(container.textContent).toContain('Para repasar')
    expect(container.textContent).toContain('Se aprueba con 6')
    expect(container.textContent).not.toMatch(/Desaprobado/i)
  })

  it('un intento de una materia autodidacta no muestra nota ni aprobado; sí cuántas salieron bien', () => {
    const { container } = dibujar({ ...base, score: undefined, autodidacta: true })
    expect(container.textContent).not.toMatch(/Aprobado|Desaprobado|\/10/i)
    expect(container.textContent).toContain('7 de 10 bien')
    expect(screen.getByText('Didáctica')).toBeTruthy()
  })
})
