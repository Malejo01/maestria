// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** COM9b · La cuenta que vino del portal tiene cómo volver al instituto, además de «Mis materias». */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({
  LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso',
  cursoCambiadoEnEstaPestana: () => false,
  CompartirConElDocente: () => null,
}))

import MateriaAutodidactaPage from './page'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'

const base = {
  id: 57,
  nombre: 'Materia de ejemplo',
  fechaExamen: null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: false,
  practicas: 0,
  resultados: 0,
  estados: [],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } },
  precioPase: 6000,
  portal: null,
}
const montar = (materia: Record<string, unknown>) =>
  render(
    <MateriaInicialProvider materia={materia as never} repaso={[] as never}>
      <MateriaAutodidactaPage />
    </MateriaInicialProvider>,
  )

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockReturnValue(new Promise(() => {}))
})
afterEach(cleanup)

describe('/autodidacta/[id] · COM9b · la cuenta del portal vuelve al instituto', () => {
  it('con volverAlInstituto: están «Mis materias» y «Volver a {instituto}», que lleva a /i/<slug>', () => {
    montar({ ...base, volverAlInstituto: { slug: 'instituto-demo', nombre: 'Instituto Demo' } })
    expect(screen.getByRole('link', { name: /Mis materias/ }).getAttribute('href')).toBe('/autodidacta')
    expect(screen.getByRole('link', { name: 'Volver a Instituto Demo' }).getAttribute('href')).toBe('/i/instituto-demo')
  })
  it('sin el dato (materia propia): solo «Mis materias»', () => {
    montar(base)
    expect(screen.getByRole('link', { name: /Mis materias/ })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Volver a / })).toBeNull()
  })
})
