import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L53 (C655) · La materia llega con su última práctica. Datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))

import { leerMateriaPersonal } from './autodidacta-server'

let resultados: unknown[]
beforeEach(() => {
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (/FROM teacher_programs\s+WHERE id = /.test(q)) return [{ id: 7, subject_name: 'Didáctica eqa', units: [], pedagogy_profile: {}, nivel: 'Superior' }]
    return /SELECT tipo, por_tema, creado_el FROM autodidacta_resultados/.test(q) ? resultados : []
  })
})

describe('leerMateriaPersonal · última práctica', () => {
  it('la trae si hay una', async () => {
    resultados = [{ tipo: 'practica', por_tema: [{ tema: 'A', correctas: 5, total: 10 }], creado_el: '2026-12-29T15:00:00Z' }]
    expect((await leerMateriaPersonal('u', 7))?.ultimaPractica).toEqual({ correctas: 5, total: 10, fecha: '2026-12-29T15:00:00.000Z' })
  })
  it('sin resultados, no va', async () => {
    resultados = []
    expect((await leerMateriaPersonal('u', 7))?.ultimaPractica).toBeUndefined()
  })
})
