// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L66 (ux87) · En el tope y sin forma de pagar, se dice cuánto sale el pase, qué trae y hasta cuándo. Datos ficticios. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), agregarPreguntas: vi.fn(), ajustarTotal: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: ({ sinCobro }: { sinCobro?: string }) => <p>{sinCobro}</p> }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'

const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

function abrir(fechaExamen: string | null) {
  pedirJson.mockResolvedValue({
    data: {
      id: 57, nombre: 'Materia', fechaExamen,
      unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
      area: null, nivel: 'Superior', hizoDiagnostico: false, practicas: 0, estados: [], plan: [],
      acceso: { pase: null, quedan: { diagnostico: 1, practica: 0, simulacro: 0 } }, precioPase: null, precioPaseSinCobro: 4500,
    },
  })
  render(<MateriaAutodidactaPage />)
  return screen.findByText(/^Con el pase de la materia/)
}

afterEach(cleanup)

describe('el tope sin forma de pagar', () => {
  it('con el examen por venir: hasta 7 días después', async () => {
    expect((await abrir(enDias(30))).textContent?.replace(/\u00a0/g, ' ')).toBe(
      'Con el pase de la materia ($ 4.500) tenés simulacros y seguís practicando hasta 7 días después de tu examen. Todavía no se puede pagar desde acá.',
    )
  })

  it('sin fecha de examen: por 7 días, sin nombrar un examen', async () => {
    expect((await abrir(null)).textContent?.replace(/\u00a0/g, ' ')).toBe(
      'Con el pase de la materia ($ 4.500) tenés simulacros y seguís practicando por 7 días. Todavía no se puede pagar desde acá.',
    )
  })
})
