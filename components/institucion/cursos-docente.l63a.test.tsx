// @vitest-environment jsdom
/** ux79 · La tarjeta del curso dice que las tareas todavía no llegan solas. Datos ficticios. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CursosDocente } from './cursos-docente'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: async () => ({ data: {} }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const curso = { id: 4, nombre: 'Curso eqa', programaId: 5, programa: 'Programa eqa', linkVigente: true, venceEl: '2027-03-19T12:00:00.000Z', creadoEl: '2026-12-20T12:00:00.000Z' }
const AVISO = 'Las tareas se imprimen o se exportan: todavía no les llegan solas.'
afterEach(cleanup)

describe('CursosDocente · ux79', () => {
  it.each([
    ['sin grupo con miembros', [5], true],
    ['con grupo con miembros', [], false],
  ])('%s', (_n, soloImprimir, seVe) => {
    render(<CursosDocente cursosIniciales={[curso]} programas={[]} programasParaArmar={[5]} programasSoloImprimir={soloImprimir} ahoraDelServidor="2026-12-29T15:00:00.000Z" />)
    expect(screen.queryByText(AVISO) !== null).toBe(seVe)
  })
})
