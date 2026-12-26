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

  it.each(['practico', 'teorico', 'mixto', 'simulacro', 'revancha', 'probar'])('BX5 · una práctica libre en modo %s con 5 no dice «Para repasar» ni «Se aprueba con 6»', (mode) => {
    const { container } = dibujar({ ...base, mode, score: 5, correct_answers: 5, assignment_id: null })
    expect(container.textContent).not.toMatch(/Para repasar|Se aprueba con|Aprobado|Desaprobado|\/10/i)
    expect(container.textContent).toContain('5 de 10 bien')
  })

  it.each(['practico', 'teorico', 'mixto'])('BX5 · una tarea de grupo en modo %s con 5 sí dice «Para repasar»', (mode) => {
    const { container } = dibujar({ ...base, mode, score: 5, correct_answers: 5, assignment_id: 12 })
    expect(container.textContent).toContain('Para repasar')
    expect(container.textContent).toContain('Se aprueba con 6')
  })

  it('un intento de una materia autodidacta no muestra nota ni aprobado; sí cuántas salieron bien', () => {
    const { container } = dibujar({ ...base, score: undefined, autodidacta: true })
    expect(container.textContent).not.toMatch(/Aprobado|Desaprobado|\/10/i)
    expect(container.textContent).toContain('7 de 10 bien')
    expect(screen.getByText('Didáctica')).toBeTruthy()
  })
})

describe('EQB34.2c · sin nada calificado en una práctica', () => {
  it('la fila dice «Quedó sin calificar», como el detalle, y no promete una revisión', () => {
    const { container } = dibujar({ ...base, score: undefined, autodidacta: true, correct_answers: 0, incorrect_answers: 0 })
    expect(container.textContent).toContain('Quedó sin calificar')
    expect(container.textContent).not.toContain('revisión')
  })
})

describe('EQB36.1 · una tarea sin nada calificado', () => {
  const pendiente = { ...base, assignment_id: 12, total_questions: 3, correct_answers: 0, incorrect_answers: 0, score: 0 }

  it('no muestra nota, «0/3» ni aprobado: dice que espera a la docente', () => {
    const { container } = dibujar(pendiente)
    expect(container.textContent).toContain('Espera que tu docente la corrija')
    expect(container.textContent).not.toMatch(/0\/3|de 10|Aprobado|Desaprobado|Para repasar|Se aprueba con/)
  })

  it('con algo calificado sigue la nota', () => {
    const { container } = dibujar({ ...pendiente, incorrect_answers: 1 })
    expect(container.textContent).toContain('0/1 calificada')
    expect(container.textContent).not.toContain('Espera que tu docente')
  })
})

describe('EQB39.2 · una tarea corregida a medias', () => {
  const parcial = { ...base, assignment_id: 12, total_questions: 5, correct_answers: 3, incorrect_answers: 0, score: 10 }

  it('la nota es por ahora y no dice si aprobó', () => {
    const { container } = dibujar(parcial)
    expect(container.textContent).toContain('Nota por ahora')
    expect(container.textContent).toContain('faltan 2 que corrige tu docente')
    expect(container.textContent).toContain('3/3 calificadas')
    expect(container.textContent).not.toMatch(/Aprobado|Desaprobado|Para repasar|Se aprueba con/)
  })

  it('completa, como siempre', () => {
    const { container } = dibujar({ ...parcial, incorrect_answers: 2 })
    expect(container.textContent).toContain('Aprobado')
    expect(container.textContent).not.toContain('por ahora')
  })
})
