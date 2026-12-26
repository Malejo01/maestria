import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L9-4a · El carácter de la unidad que no lo trae se completa en el servidor: el navegador no lo infiere. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn() }))

import { leerMateriaPersonal } from './autodidacta-server'

const unidad = (id: string, name: string, extra: object = {}) => ({ id, name, topics: [{ id: `${id}t`, name: 'Tema' }], ...extra })

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockImplementation(async (partes: TemplateStringsArray) =>
    partes.join('?').includes('FROM teacher_programs')
      ? [{ id: 7, subject_name: 'M', fecha_examen: null, pedagogy_profile: { area: 'psicologia' }, nivel: 'Superior', pase_hasta: null, programa_compartido_id: null, units: [unidad('u1', 'Estadística aplicada'), unidad('u2', 'Memoria'), unidad('u3', 'Cálculo', { caracter: 'conceptual' })] }]
      : [],
  )
})

describe('L9-4a · leerMateriaPersonal', () => {
  it('infiere el que falta (por el nombre y el área) y respeta el guardado', async () => {
    const materia = await leerMateriaPersonal('u', 7)
    expect(materia?.unidades.map((u) => u.caracter)).toEqual(['cuantitativo', 'conceptual', 'conceptual'])
  })
})
