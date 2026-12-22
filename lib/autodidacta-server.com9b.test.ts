import { beforeEach, describe, expect, it, vi } from 'vitest'

/** COM9b · Una cuenta con una materia del instituto sabe a qué portal volver (el dato sale del servidor). Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), portalDeLaMateria: vi.fn(), institutoDeLaMateria: vi.fn(), propia: { actual: false } }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: m.portalDeLaMateria, institutoDeLaMateria: m.institutoDeLaMateria }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerMateriaPersonal } from './autodidacta-server'

const unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }]
const HOY = new Date('2026-12-22T15:00:00Z')
const PORTAL = { slug: 'instituto-demo', nombre: 'Instituto Demo' }

beforeEach(() => {
  vi.clearAllMocks()
  m.propia.actual = false
  m.institutoDeLaMateria.mockResolvedValue({ id: 3, ...PORTAL })
  m.portalDeLaMateria.mockResolvedValue(PORTAL)
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) {
      return [{ id: 7, user_id: 'cuenta-1', programa_compartido_id: m.propia.actual ? null : '3', subject_name: 'Probabilidad', fecha_examen: null, units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, curso_id: null }]
    }
    return []
  })
})

describe('COM9b · volverAlInstituto', () => {
  it('una cuenta con una materia de un instituto con portal activo recibe a dónde volver, y sigue sin ser «portal» (conserva su pase y sus límites)', async () => {
    const materia = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(materia?.volverAlInstituto).toEqual(PORTAL)
    expect(materia?.portal).toBeNull()
  })
  it('una materia propia (sin programa compartido) no lleva el dato ni consulta el portal', async () => {
    m.propia.actual = true
    const materia = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(materia?.volverAlInstituto).toBeUndefined()
    expect(m.portalDeLaMateria).not.toHaveBeenCalled()
  })
  it('con el portal apagado (sin llave o sin la 074) no hay a dónde volver', async () => {
    m.portalDeLaMateria.mockResolvedValue(null)
    const materia = await leerMateriaPersonal('cuenta-1', 7, HOY)
    expect(materia?.volverAlInstituto).toBeUndefined()
  })
})

describe('COM9b · el invitado del portal', () => {
  it('trae `portal` cargado, no trae volverAlInstituto y el portal se consulta una sola vez', async () => {
    const materia = await leerMateriaPersonal('inv-1', 7, HOY, { invitado: true })
    expect(materia?.portal).toEqual(PORTAL)
    expect(materia?.volverAlInstituto).toBeUndefined()
    expect(m.portalDeLaMateria).toHaveBeenCalledTimes(1)
  })
})
