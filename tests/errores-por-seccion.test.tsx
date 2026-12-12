// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ERROR_DE_SECCION as T } from '@/lib/textos'

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException }))

import ErrorApp from '@/app/(app)/error'
import ErrorAdmin from '@/app/admin/error'
import ErrorPublica from '@/app/(publica)/error'
import ErrorEntrada from '@/app/(entrada)/error'
import ErrorAula from '@/app/(aula)/error'
import ErrorFocus from '@/app/(focus)/error'

/** LS390 · La pantalla de error de cada sección: texto amable, «Probar de nuevo» llama a reset, avisa a Sentry y no muestra el error. */
const SECCIONES = [
  ['app', ErrorApp, '/'],
  ['admin', ErrorAdmin, '/admin'],
  ['publica', ErrorPublica, '/'],
  ['entrada', ErrorEntrada, '/'],
  ['aula', ErrorAula, '/'],
  ['focus', ErrorFocus, '/'],
] as const

const SECRETO = 'Cannot read properties of undefined (reading "id") en /home/vercel/app/x.ts'
const fallo = () => Object.assign(new Error(SECRETO), { digest: 'abc123' })

beforeEach(() => captureException.mockClear())
afterEach(cleanup)

describe.each(SECCIONES)('LS390 · error.tsx de %s', (seccion, Pantalla, inicio) => {
  it('muestra el título como h1 dentro de un role="alert", con el detalle en voseo', () => {
    const { container } = render(<Pantalla error={fallo()} reset={vi.fn()} />)
    expect(container.querySelector('[role="alert"] h1')?.textContent).toBe(T.titulo)
    expect(container.textContent).toContain(T.detalle)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })

  it('el foco va al título al aparecer (LS475)', () => {
    const { container } = render(<Pantalla error={fallo()} reset={vi.fn()} />)
    const h1 = container.querySelector('h1')
    expect(document.activeElement).toBe(h1)
    expect(h1?.getAttribute('tabindex')).toBe('-1')
  })

  it('«Probar de nuevo» llama a reset', () => {
    const reset = vi.fn()
    render(<Pantalla error={fallo()} reset={reset} />)
    fireEvent.click(screen.getByRole('button', { name: T.probarDeNuevo }))
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('«Ir al inicio» lleva al inicio de la sección', () => {
    render(<Pantalla error={fallo()} reset={vi.fn()} />)
    expect(screen.getByRole('link', { name: T.irAlInicio }).getAttribute('href')).toBe(inicio)
  })

  it('avisa a Sentry con la sección y el digest', () => {
    const error = fallo()
    render(<Pantalla error={error} reset={vi.fn()} />)
    expect(captureException).toHaveBeenCalledTimes(1)
    expect(captureException).toHaveBeenCalledWith(error, expect.objectContaining({ tags: expect.objectContaining({ seccion }), extra: { digest: 'abc123' } }))
  })

  it('no muestra el mensaje del error ni su digest', () => {
    const { container } = render(<Pantalla error={fallo()} reset={vi.fn()} />)
    expect(container.textContent).not.toContain('Cannot read')
    expect(container.textContent).not.toContain('/home/vercel')
    expect(container.textContent).not.toContain('abc123')
  })
})

describe('LS390 · cobertura', () => {
  it('cada segmento con layout propio tiene su error.tsx', () => {
    for (const dir of ['(app)', 'admin', '(publica)', '(entrada)', '(aula)', '(focus)']) {
      expect(existsSync(join(__dirname, '..', 'app', dir, 'error.tsx')), dir).toBe(true)
    }
  })
})
