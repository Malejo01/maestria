import { describe, expect, it, vi } from 'vitest'

/** EQB37.2 · La pantalla filtrada pide las cortas y los ensayos ya filtrados; sin filtro, todo como antes. */
const m = vi.hoisted(() => ({ ensayos: vi.fn(async () => ({ disponible: true, ensayos: [] })), cortas: vi.fn(async () => []) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc' }) }))
vi.mock('@/lib/correcciones-server', () => ({ ensayosParaCorregir: m.ensayos }))
vi.mock('@/lib/cortas-revisadas-server', () => ({ cortasParaRevisar: m.cortas }))
vi.mock('@/lib/revision-del-alumno-server', () => ({
  intentosDelAlumnoEnLaTarea: async () => ({ intentos: new Set(), alumno: null, tarea: null }),
  preguntasErradasDelAlumno: async () => [],
  repasoDeLaTarea: async () => null,
}))

import CorreccionesPage from './page'

describe('EQB37.2 · /teacher/correcciones', () => {
  it('con ?alumno=&tarea= filtra en la consulta', async () => {
    await CorreccionesPage({ searchParams: Promise.resolve({ alumno: 'nadia', tarea: '77' }) })
    const filtro = { alumnoId: 'nadia', asignacionId: 77 }
    expect(m.ensayos).toHaveBeenLastCalledWith('doc', filtro)
    expect(m.cortas).toHaveBeenLastCalledWith('doc', filtro)
  })

  it('sin filtro no pasa ninguno', async () => {
    await CorreccionesPage({ searchParams: Promise.resolve({}) })
    expect(m.ensayos).toHaveBeenLastCalledWith('doc', null)
    expect(m.cortas).toHaveBeenLastCalledWith('doc', null)
  })
})
