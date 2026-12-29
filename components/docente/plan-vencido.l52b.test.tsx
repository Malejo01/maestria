// @vitest-environment jsdom
/** L52 · C623 (un solo texto), C625 (bloque completo solo en «Hoy»; «Volviste al plan gratis.» una vez) y C630 (tareas agotadas). */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/components/docente/opciones-de-pago', () => ({ OpcionesDePago: () => <div data-opciones /> }))

import { EstadoDelPlan } from './estado-del-plan'
import { ContadorDelPlan } from './contador-del-plan'
import type { PlanDelPanel } from './use-plan-docente'
import { estadoEnElAvatar } from '@/lib/distintivo-del-plan'
import { PLAN } from '@/lib/textos'
import { mensajeVencido } from '@/lib/planes'

const datos = (cambios: Record<string, unknown> = {}) =>
  ({
    renovar: null,
    plan: { estado: 'vencido', nivel: 1, cupo: 2, cupoGratis: 2, alumnos: 4, venceEl: '2026-12-01T00:00:00Z', diasRestantes: 0, cuestionarios: null, topeCuestionarios: 10, modalidad: 'particular', lugares: null, alumnosPorCurso: 35, ...cambios },
  }) as unknown as PlanDelPanel

const RESPONDEN = 'Tus alumnos responden las tareas que ya les mandaste.'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('C623 · un solo texto para lo que pueden hacer los alumnos', () => {
  it('el menú y el panel dicen lo mismo', () => {
    expect(estadoEnElAvatar(datos().plan).detalle).toBe(RESPONDEN)
    expect(PLAN.vencimiento.puede(2)).toContain(RESPONDEN)
  })
  it('el aviso del límite y el 402 nombran materias y grupos', () => {
    for (const t of [PLAN.limite.vencido(2), mensajeVencido(2)]) expect(t).toContain('crear materias o grupos')
  })
})

describe('C625 · el bloque del vencido', () => {
  it('completo en «Hoy»', () => {
    render(<EstadoDelPlan datos={datos()} />)
    expect(screen.getByRole('heading', { name: PLAN.vencimiento.tituloPlan })).toBeTruthy()
    expect(screen.getByText(PLAN.vencimiento.podes)).toBeTruthy()
  })

  it('en las otras secciones, una línea con «Ver planes»', () => {
    const { container } = render(<EstadoDelPlan datos={datos()} resumido />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.queryByText(PLAN.vencimiento.podes)).toBeNull()
    expect(container.textContent).toContain('Tu plan venció.')
    expect(screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href')).toBe('/precios')
  })

  it('«Volviste al plan gratis.» sale al pasar de vencido a gratis, una sola vez', async () => {
    const gratis = datos({ estado: 'gratis', alumnos: 2, venceEl: null, diasRestantes: null })
    const vista = render(<EstadoDelPlan datos={datos()} quien="d1" />)
    vista.rerender(<EstadoDelPlan datos={gratis} quien="d1" />)
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Volviste al plan gratis.'))
    cleanup()
    render(<EstadoDelPlan datos={gratis} quien="d1" />)
    expect(screen.queryByText('Volviste al plan gratis.')).toBeNull()
  })

  it('quien nunca venció no lo ve, ni otra cuenta en la misma compu, ni quien pagó', async () => {
    const gratis = datos({ estado: 'gratis', venceEl: null, diasRestantes: null })
    render(<EstadoDelPlan datos={gratis} quien="d1" />)
    await new Promise((r) => queueMicrotask(() => r(null)))
    expect(screen.queryByText('Volviste al plan gratis.')).toBeNull()
    cleanup()
    render(<EstadoDelPlan datos={datos()} quien="d1" />)
    cleanup()
    render(<EstadoDelPlan datos={gratis} quien="d2" />)
    await new Promise((r) => queueMicrotask(() => r(null)))
    expect(screen.queryByText('Volviste al plan gratis.')).toBeNull()
    cleanup()
    render(<EstadoDelPlan datos={datos({ estado: 'activo', diasRestantes: 30 })} quien="d1" />)
    cleanup()
    render(<EstadoDelPlan datos={gratis} quien="d1" />)
    await new Promise((r) => queueMicrotask(() => r(null)))
    expect(screen.queryByText('Volviste al plan gratis.')).toBeNull()
  })
})

describe('C630 · las tareas agotadas en «Hoy»', () => {
  const gratis = (cuestionarios: number) => datos({ estado: 'gratis', alumnos: 1, venceEl: null, diasRestantes: null, cuestionarios })

  it('con las 10 usadas suma «Te quedan 0 de 10 tareas» y «Ver planes»', () => {
    const { container } = render(<ContadorDelPlan datos={gratis(10)} conTareas />)
    expect(container.textContent).toContain('1 de 2 alumnos · plan gratis · Te quedan 0 de 10 tareas (cada 30 días)')
    expect(screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href')).toBe('/precios')
    expect(container.querySelector('[data-lleno="si"]')).not.toBeNull()
  })

  it('con tareas disponibles, o fuera de «Hoy», queda como estaba', () => {
    for (const nodo of [<ContadorDelPlan key="a" datos={gratis(9)} conTareas />, <ContadorDelPlan key="b" datos={gratis(10)} />]) {
      const { container } = render(nodo)
      expect(container.textContent).not.toContain('tareas')
      expect(screen.queryByRole('link')).toBeNull()
      cleanup()
    }
  })
})
