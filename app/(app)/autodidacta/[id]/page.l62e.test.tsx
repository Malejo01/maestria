// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** ux67 · Volviendo otro día, «Para reforzar: …» se ve igual, arriba de «Listo por hoy». */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T, AUTODIDACTA_PROGRESO as P } from '@/lib/textos'

const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  practicas: 1,
  resultados: 2,
  estados: [
    { tema: 'A', estado: 'reforzar', correctas: 0, total: 3 },
    { tema: 'B', estado: 'reforzar', correctas: 0, total: 3 },
  ],
  plan: [{ fecha: '2026-12-20', temas: ['A'], simulacro: false }, { fecha: '2026-12-21', temas: ['B'], simulacro: false }],
  acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } },
  precioPase: 6000,
  practicoHoy: true,
  manana: { tipo: 'temas', temas: ['B'] },
}

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('ux67 · para reforzar al volver', () => {
  it('con temas a reforzar, la línea va arriba de «Listo por hoy»', async () => {
    pedirJson.mockResolvedValueOnce({ data: base })
    render(<MateriaAutodidactaPage />)
    const linea = await screen.findByText(P.paraReforzar('A y B'))
    expect(linea.compareDocumentPosition(screen.getByText(T.paraHoyListo)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('sin temas a reforzar no aparece', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, estados: [] } })
    render(<MateriaAutodidactaPage />)
    await screen.findByText(T.paraHoyListo)
    expect(screen.queryByText(/^Para reforzar:/)).toBeNull()
  })
})
