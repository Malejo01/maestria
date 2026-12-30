import { beforeEach, describe, expect, it, vi } from 'vitest'

const resumen = vi.fn()
const la052 = vi.fn()
const crudos = vi.fn()
const sinPlan = vi.fn()

vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: (...a: unknown[]) => resumen(...a) }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: () => la052() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ lugaresCrudos: (...a: unknown[]) => crudos(...a) }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: () => sinPlan() }))
vi.mock('@/lib/invitaciones-pendientes-server', () => ({ pendientesDelGrupo: async () => [{ id: 8 }, { id: 9 }] }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: () => {} }))

import { fueraDelCupoDelGrupo } from '@/lib/fuera-del-cupo-server'

const miembro = (userId: string, dia: number) => ({ userId, nombre: userId, grupoId: 1, seSumoEl: `2026-03-0${dia}` })
const fuera = () => fueraDelCupoDelGrupo('doc', 'doc@ejemplo.test', 1)

beforeEach(() => {
  resumen.mockReset().mockResolvedValue({ estado: 'activo', cupo: 2, alumnos: 3, tipo: 'individual', alumnosPorCurso: 35 })
  la052.mockReset().mockResolvedValue(true)
  sinPlan.mockReset().mockResolvedValue({ grupos: [], materias: [] })
  crudos.mockReset().mockResolvedValue([[miembro('a', 1), miembro('b', 2), miembro('c', 3)], [], []])
})

describe('L59 (O3): quiénes del grupo no reciben', () => {
  it('plan pago pasado de cupo: afuera los últimos, adentro el resto y las invitaciones pendientes', async () => {
    expect(await fuera()).toEqual({
      userIds: ['c'],
      invitacionIds: [],
      adentro: [{ userId: 'a' }, { userId: 'b' }, { invitacionId: 8 }, { invitacionId: 9 }],
    })
  })

  it.each(['prueba', 'gratis', 'vencido', 'exento'])('con el plan %s no aplica', async (estado) => {
    resumen.mockResolvedValue({ estado, cupo: 2, alumnos: 3, tipo: 'individual', alumnosPorCurso: 35 })
    expect(await fuera()).toBeNull()
  })

  it('sin la 052, como hoy', async () => {
    la052.mockResolvedValue(false)
    expect(await fuera()).toBeNull()
  })

  it('un curso del instituto no entra en el cupo', async () => {
    sinPlan.mockResolvedValue({ grupos: [1], materias: [] })
    expect(await fuera()).toBeNull()
  })

  it('si no se puede saber, como hoy', async () => {
    crudos.mockRejectedValue(new Error('sin base'))
    expect(await fuera()).toBeNull()
  })
})
