// @vitest-environment jsdom
/** L63 (ux75-1) · «N cursos abiertos» junto a cada docente. Datos ficticios. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GestionDeLaInstitucion } from './gestion-de-la-institucion'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(cleanup)

const docente = (userId: string, nombre: string, cursosAbiertos?: number | null) => ({ userId, nombre, esCoordinacion: false, cursosAbiertos })

describe('Docentes del instituto', () => {
  it('cuenta los cursos abiertos, con su singular', () => {
    render(<GestionDeLaInstitucion invitaciones={[]} docentes={[docente('a', 'Ana', 2), docente('b', 'Beto', 1), docente('c', 'Caro', 0)]} />)
    for (const t of ['2 cursos abiertos', '1 curso abierto', '0 cursos abiertos']) expect(screen.getByText(t)).toBeTruthy()
  })
  it('sin el dato no dice nada', () => {
    render(<GestionDeLaInstitucion invitaciones={[]} docentes={[docente('a', 'Ana', null), docente('b', 'Beto')]} />)
    expect(screen.queryByText(/cursos? abiertos?/)).toBeNull()
  })
})
