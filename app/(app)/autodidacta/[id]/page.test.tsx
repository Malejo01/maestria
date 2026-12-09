// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { pedirJson, startQuiz, repasarHoy } = vi.hoisted(() => ({ pedirJson: vi.fn(), startQuiz: vi.fn(), repasarHoy: vi.fn() }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz, setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({
  RepasarHoy: (props: { nivel?: string }) => {
    repasarHoy(props)
    return null
  },
}))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => <div data-testid="pase" /> }))

import MateriaAutodidactaPage from './page'

const materia = (nivel: string) => ({
  id: 57,
  nombre: 'Didáctica de la Matemática',
  fechaExamen: null,
  unidades: [{ name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
  area: null,
  nivel,
  hizoDiagnostico: false,
  practicas: 0,
  estados: [],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } },
  precioPase: 6000,
})

beforeEach(() => {
  pedirJson.mockReset()
  startQuiz.mockReset()
  repasarHoy.mockReset()
})
afterEach(cleanup)

describe('/autodidacta/[id] · BI4: el nivel real de la materia', () => {
  it('genera con el nivel de la materia, no con «Superior» fijo', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Secundario') })
    pedirJson.mockResolvedValueOnce({ data: { questions: [{ id: 1 }] } })
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))
    await waitFor(() => expect(startQuiz).toHaveBeenCalled())
    expect(JSON.parse(String(pedirJson.mock.calls[1][1].body)).nivel).toBe('Secundario')
    expect(startQuiz.mock.calls[0][0].nivel).toBe('Secundario')
  })

  it('«Repasar hoy» recibe el nivel de la materia', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Primario'), hizoDiagnostico: true } })
    render(<MateriaAutodidactaPage />)
    await waitFor(() => expect(repasarHoy).toHaveBeenCalled())
    expect(repasarHoy.mock.calls[0][0].nivel).toBe('Primario')
  })

  it('en el pase se usa el bloque del pase con código', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByTestId('pase')).toBeTruthy()
  })
})
