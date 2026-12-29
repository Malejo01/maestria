import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L10-1 · Liberar la reserva de una práctica que no se pudo armar. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerEstadoDePracticaExtra, liberarPracticaExtra } from './practica-extra-server'

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockResolvedValue([])
})

describe('L10-1 · liberarPracticaExtra', () => {
  it('borra en una sola sentencia, solo la de este usuario y solo si no se usó', async () => {
    await liberarPracticaExtra('ana', 31)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    const [partes, ...valores] = sqlMock.mock.calls[0] as [string[], ...unknown[]]
    expect(partes.join('?').replace(/\s+/g, ' ').trim()).toBe(
      'DELETE FROM practicas_extra pe WHERE pe.id = ? AND pe.user_id = ? AND NOT EXISTS (SELECT 1 FROM quiz_attempts t WHERE t.practica_extra_id = pe.id)',
    )
    expect(valores).toEqual([31, 'ana'])
  })
})

describe('EQE5.3 · la reserva que nunca pidió sus preguntas no cuenta', () => {
  const texto = (llamada: unknown[]) => (llamada[0] as string[]).join('?').replace(/\s+/g, ' ').trim()
  const tarea = { id: 11, classroom_id: 3, teacher_id: 'profe', solo_user_id: null, solo_invitacion_id: null }
  const consultas = () => sqlMock.mock.calls.map((c) => texto(c))

  function conBase(suya: boolean, falla?: unknown) {
    sqlMock.mockImplementation(async (partes: string[]) => {
      const q = partes.join('?')
      if (q.includes('FROM classroom_assignments a') && q.includes('teacher_quizzes')) return suya ? [tarea] : []
      if (q.includes('DELETE FROM practicas_extra') && falla) throw falla
      if (q.includes('COUNT(*)')) return [{ n: 1, hechas: 1 }]
      return []
    })
  }

  it('se suelta antes de contar las de hoy, solo lo de este usuario y solo lo que no dejó rastro', async () => {
    conBase(true)
    await leerEstadoDePracticaExtra('ana', 11)
    const todas = consultas()
    const borrado = todas.findIndex((q) => q.startsWith('DELETE FROM practicas_extra'))
    expect(borrado).toBeGreaterThan(-1)
    expect(borrado).toBeLessThan(todas.findIndex((q) => q.includes('COUNT(*)')))
    expect(todas[borrado]).toContain('pe.user_id = ?')
    expect(todas[borrado]).toContain("pe.creada_el < NOW() - INTERVAL '2 minutes'")
    expect(todas[borrado]).toContain("to_jsonb(pe) ->> 'generada_el' IS NULL")
    expect(todas[borrado]).toContain('NOT EXISTS (SELECT 1 FROM quiz_attempts t WHERE t.practica_extra_id = pe.id)')
    // La fila de uso se abre a nombre del docente antes de llamar a la IA: con una sola desde la reserva, sigue contando.
    expect(todas[borrado]).toContain('NOT EXISTS (SELECT 1 FROM ai_usage_log l WHERE l.user_id = c.teacher_id AND l.created_at >= pe.creada_el)')
    expect(sqlMock.mock.calls[borrado].slice(1)).toEqual(['ana'])
  })

  it('con una tarea ajena no escribe nada', async () => {
    conBase(false)
    await leerEstadoDePracticaExtra('ana', 11)
    expect(consultas().some((q) => q.startsWith('DELETE'))).toBe(false)
  })

  it('si no se puede soltar, el estado sale igual y todo cuenta', async () => {
    conBase(true, new Error('sin base'))
    await expect(leerEstadoDePracticaExtra('ana', 11)).resolves.toMatchObject({ disponible: true, restantes: 2 })
  })
})
