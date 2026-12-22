// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** COM4d · La caja de los pases en la materia del instituto: tres ofertas en lugar del pase de siempre. Montos y fechas inventados. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }), signIn: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => <p data-pase-de-siempre="">el pase de siempre</p> }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'

const oferta = (alcance: string, extra: Record<string, unknown> = {}) => ({ alcance, montoLista: 4000, monto: 4000, descuentoInstituto: null, turno: 'Mesa de prueba', hasta: '2027-03-12', ...extra })
const TRES = [oferta('mesa_materia'), oferta('mesa_todas', { montoLista: 8000, monto: 6000, descuentoInstituto: 25 }), oferta('cuatrimestral', { hasta: '2027-07-02' })]
const base = {
  id: 57,
  nombre: 'Probabilidad',
  fechaExamen: null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  practicas: 1,
  resultados: 2,
  estados: [],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } },
  precioPase: 6000,
  portal: null,
}

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('/autodidacta/[id] · COM4d · los pases del instituto', () => {
  it('con las tres ofertas: cada una con su fecha, el beneficio, y ninguna caja del pase de siempre', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, ofertas: TRES } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByText('Una materia por mesa')).toBeTruthy()
    expect(screen.getByText('Todas mis materias de esta mesa')).toBeTruthy()
    expect(screen.getByText('Cuatrimestral')).toBeTruthy()
    expect(screen.getByText('Vale hasta el 2/7/2027')).toBeTruthy()
    expect(screen.getByText('Beneficio para estudiantes de tu instituto: 25 % off')).toBeTruthy()
    expect(container.querySelector('[data-pase-de-siempre]')).toBeNull()
    expect(container.querySelectorAll('a[href*="/precios/pagar"]')).toHaveLength(3)
  })

  it('con ofertas y el examen ya pasado, las ofertas se ven igual (son por turno, no por examen)', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, fechaExamen: '2020-01-10', ofertas: TRES } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByText('Todas mis materias de esta mesa')).toBeTruthy()
    expect(container.querySelector('[data-pase-de-siempre]')).toBeNull()
  })

  it('sin ofertas (sin precios, sin calendario) vuelve el pase de siempre y ninguna caja del instituto', async () => {
    pedirJson.mockResolvedValueOnce({ data: base })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { level: 1 })
    expect(container.querySelector('[data-pases-del-instituto]')).toBeNull()
    expect(container.querySelector('[data-pase-de-siempre]')).not.toBeNull()
  })

  it('una materia que no es del instituto sigue con el pase de siempre', async () => {
    pedirJson.mockResolvedValueOnce({ data: base })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { level: 1 })
    expect(container.querySelector('[data-pase-de-siempre]')).not.toBeNull()
    expect(container.querySelector('[data-pases-del-instituto]')).toBeNull()
  })

  it('el invitado del portal ve las ofertas y el botón de entrar, sin ningún enlace a /precios/pagar', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, portal: { slug: 'demo', nombre: 'Instituto Demo' }, ofertas: TRES } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByText('Todas mis materias de esta mesa')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Entrar con Google' })).toBeTruthy()
    expect(container.querySelector('a[href*="/precios/pagar"]')).toBeNull()
  })

  it('con el pase del instituto vigente dice cuál es y hasta cuándo, y no ofrece nada', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, acceso: { pase: '2027-03-12', quedan: { diagnostico: null, practica: null, simulacro: null } }, paseDelInstituto: { alcance: 'mesa_todas', hasta: '2027-03-12' } } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByText('Tenés el pase de todas tus materias de esta mesa hasta el 12/3/2027.')).toBeTruthy()
    expect(container.querySelector('[data-pases-del-instituto]')).toBeNull()
  })
})
