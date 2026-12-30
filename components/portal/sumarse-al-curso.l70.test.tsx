// @vitest-environment jsdom
/** L70-3 · Mientras se suma, el botón conserva el foco (aria-disabled) y un segundo toque no vuelve a pedir. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ pedirJson: vi.fn(() => new Promise(() => {})) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: m.pedirJson }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), getProviders: async () => ({}), useSession: () => ({ data: null }) }))

import { SumarseAlCurso } from './sumarse-al-curso'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

afterEach(cleanup)

describe('SumarseAlCurso · botón mientras espera', () => {
  it('no se deshabilita de verdad e ignora el segundo toque', async () => {
    const user = userEvent.setup()
    render(<SumarseAlCurso slug="demo" token={'a'.repeat(43)} curso="Análisis I" docente="Ana Docente" instituto="Instituto Demo" estado="con_cuenta" />)
    const boton = screen.getByRole('button', { name: T.sumarse.boton }) as HTMLButtonElement
    await user.click(boton)
    expect(boton.disabled).toBe(false)
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(boton)
    await user.click(boton)
    expect(m.pedirJson).toHaveBeenCalledTimes(1)
  })
})
