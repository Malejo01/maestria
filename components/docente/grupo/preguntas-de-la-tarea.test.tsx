// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PreguntasDeLaTarea } from './preguntas-de-la-tarea'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { responderConError, simularSesionVencida, esperarQueSeAsiente } from '@/tests/ayudas/sesion-vencida'

const T = PAGINA_DEL_GRUPO.tareas.masErradas

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const responder = (cuerpo: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: 200 })))

describe('CL3 · PreguntasDeLaTarea', () => {
  it('lista con h4, el conteo en texto y la correcta', async () => {
    responder({ preguntas: [{ indice: 2, consigna: 'Cuánto es 2+2', tema: 'Sumas', erraron: 3, de: 4, correcta: 'B) cuatro' }] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByRole('heading', { level: 4, name: T.titulo })).toBeTruthy()
    expect(screen.getByText(T.cuantos(3, 4))).toBeTruthy()
    expect(screen.getByText('La erraron 3 de 4 en el primer intento')).toBeTruthy()
    expect(screen.getByText(T.correcta('B) cuatro'))).toBeTruthy()
    expect(screen.getByText('Cuánto es 2+2')).toBeTruthy()
    expect(screen.getByText(T.tema('Sumas'))).toBeTruthy()
  })

  it('vacío: su texto', async () => {
    responder({ preguntas: [] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByText(T.vacio)).toBeTruthy()
  })

  it('mientras carga no dibuja nada (no empuja lo de abajo)', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(container.innerHTML).toBe('')
  })

  it('error: su texto', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByText(T.error)).toBeTruthy()
  })

  it('sesión vencida: no pinta el error (ya lo dice la franja global)', async () => {
    const avisada = simularSesionVencida()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByText(T.error)).toBeNull()
  })
})
