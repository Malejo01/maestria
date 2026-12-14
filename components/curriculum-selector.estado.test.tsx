// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CurriculumSelector } from './curriculum-selector'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })

/** LS348 · El estado de un tema o de un eje lo daba sólo un ícono (cuadro marcado, vacío o con raya): ahora también lo dice `aria-pressed`. */
describe('CurriculumSelector · estado de los temas para el lector de pantalla', () => {
  it('un tema y su eje dicen si están marcados (el eje, «mixto» cuando sólo hay algunos)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/api/curriculum/subjects')) return json({ subjects: ['Matemática'] })
        if (url.startsWith('/api/curriculum/topics')) return json({ axes: [{ eje: 'Álgebra', temas: ['Ecuaciones', 'Polinomios'] }] })
        return json({})
      }),
    )
    render(<CurriculumSelector onStartQuiz={vi.fn()} initialNivel="Secundario" initialGrado="2do Año" />)
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    const tema = await screen.findByRole('button', { name: /Ecuaciones/ })
    const eje = screen.getByRole('button', { name: /Álgebra/ })
    expect(tema.getAttribute('aria-pressed')).toBe('false')
    expect(eje.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(tema)
    expect(screen.getByRole('button', { name: /Ecuaciones/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /Álgebra/ }).getAttribute('aria-pressed')).toBe('mixed')
    fireEvent.click(screen.getByRole('button', { name: /Polinomios/ }))
    expect(screen.getByRole('button', { name: /Álgebra/ }).getAttribute('aria-pressed')).toBe('true')
  })
})
