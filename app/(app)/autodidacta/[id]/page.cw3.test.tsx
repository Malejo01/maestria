// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** CW3 · «Repasar hoy» en la materia del portal: después de «Practicá lo que quieras» (C176); sin preguntas, no hay tarjeta; fuera del portal, como hoy. */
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
import { REPASO } from '@/lib/textos'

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

describe('/autodidacta/[id] · CW3 · repaso en el portal', () => {
  it('portal con preguntas: «Repasar hoy» está, y después de «Practicá lo que quieras» en el DOM', () => {
    montar({ ...base, portal }, [pregunta])
    const practica = screen.getByRole('heading', { name: 'Practicá lo que quieras' })
    const repaso = screen.getByRole('heading', { name: REPASO.titulo })
    expect(practica.compareDocumentPosition(repaso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('button', { name: REPASO.empezar })).toBeTruthy()
  })

  it('portal sin preguntas: no hay tarjeta', () => {
    montar({ ...base, portal }, [])
    expect(screen.queryByRole('heading', { name: REPASO.titulo })).toBeNull()
  })

  it('portal sin resultados: no hay tarjeta ni se pide', () => {
    montar({ ...base, portal, resultados: 0, practicas: 0 }, [])
    expect(screen.queryByRole('heading', { name: REPASO.titulo })).toBeNull()
    expect(pedirJson).not.toHaveBeenCalledWith(expect.stringContaining('/api/student/repaso'), expect.anything())
  })

  it('fuera del portal: una sola tarjeta (la de siempre), no duplicada', () => {
    montar({ ...base, portal: null, hizoDiagnostico: true }, [pregunta])
    expect(screen.getAllByRole('heading', { name: REPASO.titulo })).toHaveLength(1)
  })
})
