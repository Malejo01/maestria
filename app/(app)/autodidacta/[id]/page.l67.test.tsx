// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L67-2 · Lo que pide «Me preparo solo» llega al modelo. */
const { pedirJson, startQuiz, agregarPreguntas, ajustarTotal, setActiveView } = vi.hoisted(() => ({
  pedirJson: vi.fn(),
  startQuiz: vi.fn(),
  agregarPreguntas: vi.fn(() => true),
  ajustarTotal: vi.fn(),
  setActiveView: vi.fn(),
}))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz, agregarPreguntas, ajustarTotal, setActiveView }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'

import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'

const materia = {
  id: 57, nombre: 'Didáctica de la Matemática', fechaExamen: null,
  unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
  area: null, nivel: 'Superior', hizoDiagnostico: false, practicas: 0, estados: [], plan: [],
  acceso: { pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } }, precioPase: 6000,
}

beforeEach(() => pedirJson.mockResolvedValue({ data: materia }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L67-2 · /autodidacta/[id]', () => {
  it('el diagnóstico: la materia, el tema y el nivel llegan al modelo', async () => {
    const f = vi.fn(async (..._: unknown[]) => new Response('{"questions":[]}', { headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', f)
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Didáctica de la Matemática', 'Fracciones', 'Superior')
  })
})
