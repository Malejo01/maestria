import { describe, expect, it, vi } from 'vitest'

/** EQB40.1b · La «Nota de tareas» de «Mis alumnos» dice lo que falta corregir. Datos ficticios. */
const filas = vi.hoisted(() => ({ mejores: [] as Record<string, unknown>[] }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) => {
    const texto = partes.join('?')
    if (texto.includes('AS tareas_entregadas')) return [{ user_id: 'ana', ultima_vez: '2026-12-01', intentos: 1, tareas_entregadas: 1, correctas: 0, calificadas: 0 }]
    if (texto.includes('GROUP BY att.user_id, att.assignment_id')) return filas.mejores
    if (texto.includes('FROM classroom_members m') && texto.includes("m.status = 'active'") && texto.includes('joined_at')) {
      return [{ user_id: 'ana', display_name: 'Ana', contexto: null, joined_at: '2026-11-01', grupo_id: 1, grupo_nombre: 'A', materia_id: 1, subject_name: 'Lengua', join_code: 'ABC234', is_guest: true }]
    }
    return []
  },
}))

import { leerMisAlumnos } from './alumnos-docente-server'

const ana = async (mejores: Record<string, unknown>[]) => {
  filas.mejores = mejores
  return (await leerMisAlumnos('docente')).alumnos[0] as { porCorregir?: number }
}

describe('leerMisAlumnos', () => {
  it('suma lo pendiente que puede cambiar la nota, tarea por tarea', async () => {
    const a = await ana([
      { user_id: 'ana', assignment_id: 1, mejor: 1, sin_calificar: 2, mejor_completo: null, tope_pendiente: 10 },
      { user_id: 'ana', assignment_id: 2, mejor: 1, sin_calificar: 3, mejor_completo: 10, tope_pendiente: 6 },
    ])
    expect(a.porCorregir).toBe(2)
  })
  it('sin pendientes no viene', async () => {
    expect(await ana([{ user_id: 'ana', assignment_id: 1, mejor: 1, sin_calificar: 0 }])).not.toHaveProperty('porCorregir')
  })
})
