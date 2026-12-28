// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

// EQB27.1b · El muro del aviso (?muro=1) es «pasales el link» solo para la docente de curso en el plan gratis.

const muro = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }))
const plan = vi.hoisted(() => ({ actual: {} as Record<string, unknown> }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams('muro=1'),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('next/dynamic', () => ({
  default: (cargar: () => Promise<unknown>) => (props: Record<string, unknown>) => {
    if (String(cargar).includes('muro-del-tercer-alumno')) muro.props = props
    return null
  },
}))
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => ({}) }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/components/docente/materia-de-ejemplo', () => ({ AvisoDeEjemplo: () => null, EVENTO_EJEMPLO: 'ejemplo', useMateriaDeEjemplo: () => null }))
vi.mock('@/components/docente/primeros-pasos', () => ({ PrimerosPasos: () => null }))
vi.mock('@/components/docente/demo-guiada', () => ({ AccionesDeLaDemo: () => null, DemoGuiada: () => null, useDemo: () => ({ arrancar: vi.fn(), creando: false, error: null }) }))
vi.mock('@/components/docente/aviso-de-prueba', () => ({ AvisoDePrueba: () => null }))
vi.mock('@/components/docente/estado-del-plan', () => ({ EstadoDelPlan: () => null }))
vi.mock('@/components/docente/contador-del-plan', () => ({ ContadorDelPlan: () => null }))
vi.mock('@/components/docente/use-plan-docente', () => ({ usePlanDocente: () => ({ datos: { plan: plan.actual, renovar: null }, recargar: () => {}, cargado: true }) }))
vi.mock('@/components/docente/use-esta-semana', () => ({ EVENTO_VER_DETALLE_SEMANA: 'detalle', useEstaSemana: () => ({ datos: null, fallo: false }) }))
vi.mock('@/components/docente/esta-semana', () => ({ EstaSemana: () => null }))

import { PanelDelDocente } from './panel-del-docente'

beforeEach(() => {
  muro.props = null
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PanelDelDocente · la modalidad que recibe el muro del aviso', () => {
  const montar = (estado: string) => {
    plan.actual = { estado, modalidad: 'curso', cupoGratis: 2, alumnosPorCurso: 35 }
    render(<PanelDelDocente />)
    return muro.props
  }

  it('curso en el plan gratis: la de curso', () => {
    expect(montar('gratis')?.modalidad).toBe('curso')
  })

  it('curso con plan pago: ninguna (no se le habla del plan gratis)', () => {
    expect(montar('activo')?.modalidad ?? null).toBeNull()
  })
})
