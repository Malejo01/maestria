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
