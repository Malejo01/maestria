// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { DominioPorTema } from './dominio-por-tema'

afterEach(cleanup)

describe('EQC1.9 · qué nota es cada una', () => {
  const tema = { subject: 'Mate', topic_id: 't1', topic_name: 'Suma de fracciones', max_score: 10, attempts_count: 2, last_attempt_at: '2026-12-20T10:00:00Z' }

  it('el título dice que es la mejor nota, y cada tema «Tu mejor vez»', () => {
    render(<DominioPorTema temas={[tema]} iconoDe={() => () => null} />)
    expect(screen.getByRole('heading', { name: 'Tu mejor nota por tema' })).toBeTruthy()
    expect(screen.getByText('Tu mejor vez: 10 de 10')).toBeTruthy()
  })
})

describe('EQE1.4 · la nota va sola', () => {
  it('sin un ícono al lado, que con «0 de 10» parecía una mejora', () => {
    render(<DominioPorTema temas={[{ subject: 'Mate', topic_id: 't1', topic_name: 'Suma', max_score: 0, attempts_count: 1, last_attempt_at: '2026-12-20T10:00:00Z' }]} iconoDe={() => () => null} />)
    expect(screen.getByRole('listitem').querySelector('svg')).toBeNull()
  })
})

describe('EQC7.2 · por qué un tema flojo puede tener un 10', () => {
  it('una línea lo explica bajo el título', () => {
    render(<DominioPorTema temas={[{ subject: 'Mate', topic_id: 't1', topic_name: 'Suma', max_score: 10, attempts_count: 2, last_attempt_at: '2026-12-20T10:00:00Z' }]} iconoDe={() => () => null} />)
    expect(screen.getByText('La vez que mejor te salió cada tema. Arriba ves cómo venís en general.')).toBeTruthy()
  })
})
