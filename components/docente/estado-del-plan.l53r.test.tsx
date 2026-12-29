// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { EstadoDelPlan } from './estado-del-plan'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const vencido = { plan: { estado: 'vencido', nivel: 1, cupo: 5, alumnos: 6, cupoGratis: 2, diasRestantes: 0 }, renovar: null } as unknown as PlanDelPanel

describe('L53: la marca de «vencido» es de una cuenta', () => {
  it('sin saber de quién es, no se guarda nada', () => {
    render(<EstadoDelPlan datos={vencido} />)
    expect(window.localStorage.length).toBe(0)
  })
  it('con la cuenta, sí', () => {
    render(<EstadoDelPlan datos={vencido} quien="d1" />)
    expect(window.localStorage.getItem('maestria:plan-vencido:d1')).toBe('1')
  })
})
