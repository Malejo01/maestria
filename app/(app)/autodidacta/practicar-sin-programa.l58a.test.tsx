// @vitest-environment jsdom
/** L58 · C687 (revisión) — El camino a /practicar está al pie de la lista y de la materia; en una materia del portal, no. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/autodidacta/practicar-sin-programa', () => ({ PracticarSinPrograma: () => <a href="/practicar">camino a practicar</a> }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'x', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/como-te-fue', () => ({ ComoTeFue: () => null }))

import { AutodidactaCliente } from './autodidacta-cliente'
import MateriaPage from './[id]/page'

const materia = {
  id: 57, nombre: 'Didáctica', fechaExamen: null, unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }] }], area: null, nivel: 'Superior',
  hizoDiagnostico: false, temasEditables: true, practicas: 0, resultados: 0, estados: [], plan: [], acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } }, precioPase: 6000,
}
const camino = () => screen.queryByRole('link', { name: 'camino a practicar' })

beforeEach(() => {
  pedirJson.mockReset()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('C687 · el camino a /practicar', () => {
  it('al pie de la lista de materias', () => {
    pedirJson.mockResolvedValue({ data: {} })
    render(<AutodidactaCliente inicial={{ estado: { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] } as never, resumen: [] }} />)
    expect(camino()).not.toBeNull()
  })

  it.each([
    ['una materia propia', undefined, true],
    ['una materia del portal', { slug: 'demo', nombre: 'Demo' }, false],
  ])('al pie de %s', async (_c, portal, esta) => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia, ...(portal ? { portal } : {}) } }).mockResolvedValue({ data: {} })
    render(<MateriaPage />)
    await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
    expect(camino() !== null).toBe(esta)
  })
})
