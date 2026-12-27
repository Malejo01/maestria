// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** CI2 · «Para hoy» con la práctica de hoy hecha: «Listo por hoy», qué toca mañana y «Practicar otra vez» (secundario, mismos apagados). */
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
import { AUTODIDACTA as T } from '@/lib/textos'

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
  estados: [],
  plan: [{ fecha: '2026-12-20', temas: ['A'], simulacro: false }, { fecha: '2026-12-21', temas: ['B'], simulacro: false }],
  acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } },
  precioPase: 6000,
}

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('/autodidacta/[id] · CI2 · Listo por hoy', () => {
  it('con la práctica de hoy: «Listo por hoy.», «Mañana: B» y «Practicar otra vez»; sin «Práctica de hoy» y sin región viva', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, practicoHoy: true, manana: { tipo: 'temas', temas: ['B'] } } })
    const { container } = render(<MateriaAutodidactaPage />)
    const otraVez = await screen.findByRole('button', { name: T.paraHoyOtraVez })
    expect(screen.getByText(T.paraHoyListo)).toBeTruthy()
    expect(screen.getByText('Mañana: B')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Práctica de hoy/ })).toBeNull()
    const bloque = container.querySelector('[data-practica-de-hoy]') as HTMLElement
    expect(bloque.querySelector('[role="status"], [role="alert"], [aria-live]')).toBeNull()
    expect((otraVez as HTMLButtonElement).disabled).toBe(false)
  })

  it('mañana simulacro y mañana el examen', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, practicoHoy: true, manana: { tipo: 'simulacro' } } })
    render(<MateriaAutodidactaPage />)
    // CJ7b: sin pase no se promete el simulacro; con pase, sí.
    expect(await screen.findByText(T.paraHoyMananaRepasar)).toBeTruthy()
    cleanup()
    pedirJson.mockResolvedValueOnce({ data: { ...base, practicoHoy: true, manana: { tipo: 'simulacro' }, acceso: { pase: '2027-01-30', quedan: { diagnostico: null, practica: null, simulacro: null } } } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(T.paraHoyMananaSimulacro)).toBeTruthy()
    cleanup()
    pedirJson.mockResolvedValueOnce({ data: { ...base, practicoHoy: true, manana: { tipo: 'examen' } } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(T.paraHoyMananaExamen)).toBeTruthy()
  })

  it('L18-a · sin usos, ni «Práctica de hoy» ni «Practicar otra vez»: la línea que explica y manda a Mi progreso', async () => {
    const sinUsos = { ...base.acceso, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } }
    for (const extra of [{}, { practicoHoy: true, manana: { tipo: 'temas', temas: ['B'] } }]) {
      pedirJson.mockResolvedValueOnce({ data: { ...base, acceso: sinUsos, ...extra } })
      render(<MateriaAutodidactaPage />)
      expect((await screen.findByRole('link', { name: T.sinCupoHoyEnlace })).getAttribute('href')).toBe('/history?tab=materias')
      expect(screen.queryByRole('button', { name: /Práctica de hoy/ })).toBeNull()
      expect(screen.queryByRole('button', { name: T.paraHoyOtraVez })).toBeNull()
      expect(screen.queryByText(T.cuentaComoGratis)).toBeNull()
      cleanup()
    }
  })

  it('sin practicoHoy, todo como siempre', async () => {
    pedirJson.mockResolvedValueOnce({ data: base })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: /Práctica de hoy/ })).toBeTruthy()
    expect(screen.queryByText(T.paraHoyListo)).toBeNull()
    expect(screen.queryByRole('button', { name: T.paraHoyOtraVez })).toBeNull()
  })
})
