import { beforeEach, describe, expect, it, vi } from 'vitest'

const leerResumen = vi.fn()
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: (...a: unknown[]) => leerResumen(...a) }))
const captura = vi.fn()
vi.mock('@/lib/observability', () => ({ captureRouteFailure: (...a: unknown[]) => captura(...a) }))

import { planDelPanel } from './plan-del-panel-server'

const resumen = (extra: Record<string, unknown> = {}) => ({
  estado: 'activo',
  nivel: 2,
  cupo: 20,
  alumnos: 5,
  venceEl: null,
  diasRestantes: null,
  avisoDePruebaPendiente: false,
  cupoGratis: 3,
  topeCuestionarios: 5,
  cuestionarios: null,
  docenteNuevo: false,
  tipo: 'particular',
  aulaCursos: 0,
  alumnosPorCurso: 35,
  permiteIndividual: true,
  permiteImprimirYMoodle: true,
  fundadoraDesde: null,
  ...extra,
})

beforeEach(() => {
  leerResumen.mockReset()
})

describe('AQ1 · el plan del panel, leído en el servidor', () => {
  it('devuelve el resumen y lo que se le ofrece para renovar', async () => {
    leerResumen.mockResolvedValue(resumen())
    const r = await planDelPanel('u1', 'a@b.c')
    expect(leerResumen).toHaveBeenCalledWith('u1', 'a@b.c')
    expect(r.plan.estado).toBe('activo')
    expect(r).toHaveProperty('renovar')
  })

  it('si la lectura falla, la válvula: plan exento y nada que renovar (el panel no se cierra)', async () => {
    leerResumen.mockImplementation(() => {
      throw new Error('sin base')
    })
    const r = await planDelPanel('u1', null)
    expect(r.plan.estado).toBe('exento')
    expect(r.renovar).toBeNull()
    expect(captura).toHaveBeenCalledTimes(1)
  })
})
