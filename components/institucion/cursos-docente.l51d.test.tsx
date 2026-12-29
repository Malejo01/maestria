// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** L51 (C614) · El diálogo de cerrar dice en qué grupo siguen los alumnos. Datos ficticios. */
const pedirJson = vi.fn(async () => ({ data: { pasan: 6, total: 6, corto: null, materia: 'Didáctica eqa' } }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: () => pedirJson() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

import { CursosDocente } from './cursos-docente'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

const curso = { id: 4, nombre: 'Curso eqa', programaId: 5, programa: 'Programa eqa', linkVigente: true, venceEl: '2027-03-19T12:00:00.000Z', creadoEl: '2026-12-20T12:00:00.000Z' }
afterEach(cleanup)

describe('cerrar un curso', () => {
  it('nombra el grupo de tareas de la materia', async () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={[]} ahoraDelServidor="2026-12-29T15:00:00.000Z" />)
    await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.boton }))
    expect(await screen.findByText('6 alumnos siguen en el grupo de tareas de Didáctica eqa y pasan a contar en tu plan.')).toBeTruthy()
  })
})
