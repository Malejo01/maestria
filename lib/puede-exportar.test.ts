import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334 · En el plan gratis no hay exportación a Moodle; si no se puede saber el plan, se deja exportar (la válvula de siempre). */
const m = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: m.pedirJson }))

import { puedeExportarAMoodle } from './puede-exportar'

beforeEach(() => vi.clearAllMocks())

describe('puedeExportarAMoodle', () => {
  it('pregunta el plan a /api/teacher/plan', async () => {
    m.pedirJson.mockResolvedValue({ data: { plan: { permiteImprimirYMoodle: true } } })
    await puedeExportarAMoodle()
    expect(m.pedirJson).toHaveBeenCalledWith('/api/teacher/plan')
  })
  it('el plan lo permite: true', async () => {
    m.pedirJson.mockResolvedValue({ data: { plan: { permiteImprimirYMoodle: true } } })
    expect(await puedeExportarAMoodle()).toBe(true)
  })
  it('el plan gratis no lo permite: false', async () => {
    m.pedirJson.mockResolvedValue({ data: { plan: { permiteImprimirYMoodle: false } } })
    expect(await puedeExportarAMoodle()).toBe(false)
  })
  it('si no se puede leer el plan (error), se deja exportar', async () => {
    m.pedirJson.mockResolvedValue({ error: 'No pudimos cargar el plan' })
    expect(await puedeExportarAMoodle()).toBe(true)
  })
  it('un plan sin el dato (undefined) también deja exportar: solo un false explícito bloquea', async () => {
    m.pedirJson.mockResolvedValue({ data: { plan: {} } })
    expect(await puedeExportarAMoodle()).toBe(true)
  })
})
