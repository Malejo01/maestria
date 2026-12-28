// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LinkDeGrupo } from './link-de-grupo'
import type { ResultadoVistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { GRUPO } from '@/lib/textos'

/** EQD8.1 · Link de un grupo cerrado: a quien era parte se le dice dónde está lo que hizo. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated', update: vi.fn() }), signIn: vi.fn() }))
afterEach(cleanup)

const cerrado = (extra: object) => ({ ok: false, status: 403, error: 'Ese grupo está cerrado.', ...extra }) as ResultadoVistaDelGrupo

describe('grupo cerrado', () => {
  it('a quien era parte, con el botón a Mis tareas', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={cerrado({ eraParte: true })} />)
    expect(screen.getByText(GRUPO.cerradoEraParte)).toBeTruthy()
    expect(screen.getByRole('link', { name: GRUPO.yaEstas.boton }).getAttribute('href')).toBe('/aulas')
  })
  it('a quien no, como siempre', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={cerrado({})} />)
    expect(screen.queryByText(GRUPO.cerradoEraParte)).toBeNull()
    expect(screen.queryByRole('link', { name: GRUPO.yaEstas.boton })).toBeNull()
  })
})
