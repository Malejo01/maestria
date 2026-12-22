// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** COM6b · «¿Cómo te fue?» en la materia del portal: aparece solo con `comoTeFuePendiente`; fuera del portal, la tarjeta de siempre (con el examen pasado). */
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
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: false,
  practicas: 2,
  resultados: 3,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } },
  precioPase: 6000,
}
const portal = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
const pregunta = { id: 'q1', topicName: 'A', topic: 't1' } as never

const montar = (materia: Record<string, unknown>, repaso: unknown[]) =>
  render(
    <MateriaInicialProvider materia={materia as never} repaso={repaso as never}>
      <MateriaAutodidactaPage />
    </MateriaInicialProvider>,
  )

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockReturnValue(new Promise(() => {}))
})
afterEach(cleanup)

describe('/autodidacta/[id] · COM6b · «¿Cómo te fue?» en el portal', () => {
  it('en el portal con un turno pendiente: la tarjeta está, con los tres botones de Mauro', () => {
    montar({ ...base, portal, comoTeFuePendiente: { turno: 'Mesa ficticia' } }, [])
    expect(screen.getByRole('heading', { name: '¿Cómo te fue?' })).toBeTruthy()
    for (const n of ['Aprobé', 'No aprobé', 'No rendí']) expect(screen.getByRole('button', { name: n, exact: true })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Todavía no rendí' })).toBeNull()
  })
  it('en el portal sin nada pendiente (o sin el dato): no hay tarjeta', () => {
    montar({ ...base, portal, comoTeFuePendiente: null }, [])
    expect(screen.queryByRole('heading', { name: '¿Cómo te fue?' })).toBeNull()
    cleanup()
    montar({ ...base, portal }, [])
    expect(screen.queryByRole('heading', { name: '¿Cómo te fue?' })).toBeNull()
  })
  it('fuera del portal el dato no cuenta: sin examen pasado no hay tarjeta', () => {
    montar({ ...base, portal: null, comoTeFuePendiente: { turno: 'Mesa ficticia' } }, [])
    expect(screen.queryByRole('heading', { name: '¿Cómo te fue?' })).toBeNull()
  })
})
