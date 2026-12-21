// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const m = vi.hoisted(() => ({ pathname: { actual: '/autodidacta' }, replace: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => m.pathname.actual, useRouter: () => ({ replace: m.replace }) }))

import { SoloEnLaMateria } from './solo-en-la-materia'

beforeEach(() => m.replace.mockReset())
afterEach(cleanup)

describe('SoloEnLaMateria', () => {
  it('en la lista exacta manda al destino y no dibuja la lista', () => {
    m.pathname.actual = '/autodidacta'
    render(<SoloEnLaMateria destino="/i/instituto-demo"><p>La lista</p></SoloEnLaMateria>)
    expect(m.replace).toHaveBeenCalledWith('/i/instituto-demo')
    expect(screen.queryByText('La lista')).toBeNull()
    expect(screen.getByText(/Te llevamos/)).toBeTruthy()
  })

  it('dentro de una materia no hace nada', () => {
    m.pathname.actual = '/autodidacta/57'
    render(<SoloEnLaMateria destino="/i/instituto-demo"><p>La materia</p></SoloEnLaMateria>)
    expect(m.replace).not.toHaveBeenCalled()
    expect(screen.getByText('La materia')).toBeTruthy()
  })
})
