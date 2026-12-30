// @vitest-environment jsdom
/** ux74-4 · El aviso de K12 explica el cupo antes de decir quién queda afuera. Datos ficticios. */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'
import { CursosDocente } from './cursos-docente'

const respuesta = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: async () => ({ data: respuesta() }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const curso = { id: 4, nombre: 'Curso eqa', programaId: 5, programa: 'Programa eqa', linkVigente: true, venceEl: '2027-03-19T12:00:00.000Z', creadoEl: '2026-12-20T12:00:00.000Z' }
afterEach(cleanup)

async function aviso(datos: Record<string, unknown>) {
  respuesta.mockReturnValue({ pasan: 36, total: 36, materia: 'Materia eqa', conOtrosCursos: false, ...datos })
  render(<CursosDocente cursosIniciales={[curso]} programas={[]} ahoraDelServidor="2026-12-29T15:00:00.000Z" />)
  await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.boton }))
  await waitFor(() => expect(document.querySelectorAll('[data-al-plan] p').length).toBeGreaterThan(1))
  return [...document.querySelectorAll('[data-al-plan] p')].slice(1).map((p) => p.textContent)
}
const gratis = { tipo: 'gratis', particulares: 2, porCurso: 35 }

describe('en el gratis con un curso', () => {
  it('uno afuera: el cupo, quién queda afuera y qué pasa, en ese orden', async () => {
    expect(await aviso({ corto: gratis, fuera: 1 })).toEqual([
      'Tu plan alcanza para 2 alumnos particulares y un curso de hasta 35, así que 1 queda afuera. Hasta que amplíes el plan no vas a poder mandar tareas nuevas.',
    ])
  })
  it('varios, y con otros cursos del instituto abiertos', async () => {
    expect(await aviso({ corto: gratis, fuera: 3, conOtrosCursos: true })).toEqual([
      'Tu plan alcanza para 2 alumnos particulares y un curso de hasta 35, así que 3 quedan afuera. Hasta que amplíes el plan no vas a poder mandar tareas nuevas fuera de los cursos del instituto.',
    ])
  })
})

describe('con los otros planes, el cupo también va primero', () => {
  it.each([
    ['plan pago', { tipo: 'cupo', cupo: 35 }, T.docente.cerrar.cortoPorCupo(35, 36)],
    ['Aula', { tipo: 'porCurso', porCurso: 35 }, T.docente.cerrar.cortoPorCurso(35)],
  ])('%s', async (_, corto, cupo) => {
    expect(await aviso({ corto, fuera: 1 })).toEqual([cupo, `${T.docente.cerrar.fueraDelCupo(1)} ${T.docente.cerrar.sinTareasParaLosDeAfuera(1)}`])
  })
})
