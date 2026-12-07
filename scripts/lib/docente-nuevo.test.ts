import { describe, expect, it } from 'vitest'
import { opcionesDelDocenteNuevo } from './docente-nuevo'

describe('opcionesDelDocenteNuevo', () => {
  it('por defecto: DOCENTE con onboarding hecho', () => {
    expect(opcionesDelDocenteNuevo(['--env=staging'])).toMatchObject({ role: 'DOCENTE', isOnboarded: true, modalidad: null, planPago: false })
  })
  it('--sin-rol: sin rol y sin onboarding', () => {
    expect(opcionesDelDocenteNuevo(['--sin-rol'])).toMatchObject({ role: null, isOnboarded: false, modalidad: null })
  })
  it('--modalidad= se lee y se valida', () => {
    expect(opcionesDelDocenteNuevo(['--modalidad=curso']).modalidad).toBe('curso')
    expect(() => opcionesDelDocenteNuevo(['--modalidad=otra'])).toThrow()
  })
  it('mantiene --plan-pago y --fundador', () => {
    expect(opcionesDelDocenteNuevo(['--plan-pago', '--fundador'])).toMatchObject({ planPago: true, fundador: true })
  })
})
