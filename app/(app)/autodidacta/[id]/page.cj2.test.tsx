// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** CJ2 · La semana del examen sabe lo que ya hiciste hoy: «listo por hoy» una sola vez, la línea de lo gratis solo sin pase. */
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

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: enDias(5),
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  practicas: 1,
  resultados: 2,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }],
  plan: [{ fecha: enDias(0), temas: ['A'], simulacro: true, corto: true }, { fecha: enDias(1), temas: ['A'], simulacro: true, corto: true }],
  acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } },
  precioPase: 6000,
  practicoHoy: true,
  manana: { tipo: 'simulacro' },
}
const conPase = { ...base.acceso, pase: '2027-01-30', quedan: { diagnostico: 0, practica: 2, simulacro: 2 } }

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('/autodidacta/[id] · CJ2 · la semana del examen', () => {
  it('a 5 días con pase y simulacro de hoy: «listo por hoy», «Mañana: simulacro» y el botón secundario; sin «Para hoy»', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, acceso: conPase } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(/Te faltan 5 días: listo por hoy\./)).toBeTruthy()
    expect(screen.getByText(T.paraHoyMananaSimulacro)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hacer otro simulacro de 20 minutos' })).toBeTruthy()
    expect(screen.queryByText(T.paraHoy)).toBeNull()
    expect(screen.queryByText(T.cuentaComoGratis)).toBeNull()
  })

  it('a 5 días sin pase con práctica de hoy: «listo por hoy» una sola vez y la línea de lo gratis bajo «Practicar otra vez»', async () => {
    pedirJson.mockResolvedValueOnce({
      data: { ...base, plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }, { fecha: enDias(1), temas: ['B'], simulacro: false }], manana: { tipo: 'temas', temas: ['B'] } },
    })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: T.paraHoyOtraVez })).toBeTruthy()
    expect(screen.getAllByText(/listo por hoy/i)).toHaveLength(1)
    expect(screen.getAllByText('Mañana: B')).toHaveLength(1)
    expect(screen.getByText(T.cuentaComoGratis)).toBeTruthy()
  })

  it('con pase, «Practicar otra vez» no lleva la línea de lo gratis', async () => {
    pedirJson.mockResolvedValueOnce({
      data: { ...base, acceso: conPase, fechaExamen: enDias(20), plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }, { fecha: enDias(1), temas: ['B'], simulacro: false }], manana: { tipo: 'temas', temas: ['B'] } },
    })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: T.paraHoyOtraVez })).toBeTruthy()
    expect(screen.queryByText(T.cuentaComoGratis)).toBeNull()
  })
})

describe('/autodidacta/[id] · COM4a · el piloto ve lo mismo que quien tiene el pase', () => {
  const piloto = { pilotoGratis: true, acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } }

  it('con la práctica de hoy no dice «cuenta como una de tus prácticas gratis»', async () => {
    pedirJson.mockResolvedValueOnce({
      data: { ...base, ...piloto, fechaExamen: enDias(20), plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }, { fecha: enDias(1), temas: ['B'], simulacro: false }], manana: { tipo: 'temas', temas: ['B'] } },
    })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: T.paraHoyOtraVez })).toBeTruthy()
    expect(screen.queryByText(T.cuentaComoGratis)).toBeNull()
  })

  it('el mismo caso sin la marca sí lo dice (control)', async () => {
    pedirJson.mockResolvedValueOnce({
      data: { ...base, fechaExamen: enDias(20), plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }, { fecha: enDias(1), temas: ['B'], simulacro: false }], manana: { tipo: 'temas', temas: ['B'] } },
    })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: T.paraHoyOtraVez })).toBeTruthy()
    expect(screen.getByText(T.cuentaComoGratis)).toBeTruthy()
  })

  it('en la semana del final toca el simulacro (no el repaso) y mañana se promete el simulacro', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, ...piloto } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(T.paraHoyMananaSimulacro)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hacer otro simulacro de 20 minutos' })).toBeTruthy()
    expect(screen.queryByText(T.cuentaComoGratis)).toBeNull()
  })

  it('sin la marca (cuenta de verdad gratis) sigue el repaso y lo gratis', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base } })
    render(<MateriaAutodidactaPage />)
    await screen.findByText(/Te faltan 5 días/)
    expect(screen.queryByText(T.paraHoyMananaSimulacro)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hacer otro simulacro de 20 minutos' })).toBeNull()
  })
})
