/**
 * L58 · C687 — «Practicar» llega con `?practicar=1`: con una sola materia va a ella; con varias o ninguna, la lista.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: vi.fn(), leer: vi.fn(), redirect: vi.fn((a: string) => { throw new Error(`REDIRECT ${a}`) }) }))
vi.mock('next/navigation', () => ({ redirect: m.redirect }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.viewer }))
vi.mock('@/lib/autodidacta-server', () => ({ leerAutodidacta: m.leer }))
vi.mock('@/lib/repaso-server', () => ({ paraRepasarHoy: vi.fn(async () => []) }))
vi.mock('@/lib/resumen-de-materias-server', () => ({ leerResumenDeMaterias: vi.fn(async () => ({ materias: [] })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/tope-de-materias-server', () => ({ materiasQueCuentan: vi.fn(async () => 1) }))
vi.mock('./autodidacta-cliente', () => ({ AutodidactaCliente: () => null }))

import AutodidactaPage from './page'

const materias = (...ids: number[]) => ({ disponible: true, materias: ids.map((id) => ({ id })), archivadas: [] })
const abrir = (consulta: Record<string, string> = {}) => AutodidactaPage({ searchParams: Promise.resolve(consulta) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.mockResolvedValue({ id: 'alu-1', isGuest: false, role: 'ALUMNO' })
  m.leer.mockResolvedValue(materias(42))
})

describe('C687 · /autodidacta?practicar=1', () => {
  it('con una sola materia, va a ella', async () => {
    await expect(abrir({ practicar: '1' })).rejects.toThrow('REDIRECT /autodidacta/42')
  })

  it.each([
    ['varias', materias(1, 2)],
    ['ninguna', materias()],
  ])('con %s, la lista', async (_c, estado) => {
    m.leer.mockResolvedValue(estado)
    await expect(abrir({ practicar: '1' })).resolves.toBeTruthy()
    expect(m.redirect).not.toHaveBeenCalled()
  })

  it('sin `practicar` (la lista de siempre, para agregar otra) no redirige aunque haya una', async () => {
    await expect(abrir()).resolves.toBeTruthy()
    expect(m.redirect).not.toHaveBeenCalled()
  })
})
