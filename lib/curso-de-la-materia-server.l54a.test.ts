import { describe, expect, it, vi } from 'vitest'

/** C662 · La lectura de la materia dice si su curso se cerró. */
const m = vi.hoisted(() => ({ cerro: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ leerComoTeVeTuDocente: vi.fn(), sugerenciaParaLaMateria: vi.fn() }))
vi.mock('@/lib/progreso-compartido-server', () => ({ leerConsentimiento: async () => ({ curso: null }) }))
vi.mock('@/lib/curso-cerrado-server', () => ({ seCerroSuCurso: m.cerro }))

import { leerCursoDeLaMateria } from './curso-de-la-materia-server'

describe('L54', () => {
  it('con el curso cerrado suma `cerrado`', async () => {
    m.cerro.mockResolvedValue(true)
    expect(await leerCursoDeLaMateria('u1', 70)).toEqual({ curso: null, cerrado: true })
    expect(m.cerro).toHaveBeenCalledWith('u1', 70)
  })
  it('sin él, como siempre', async () => {
    m.cerro.mockResolvedValue(false)
    expect(await leerCursoDeLaMateria('u1', 70)).toEqual({ curso: null })
  })
})
