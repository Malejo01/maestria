// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExportarMoodle } from './exportar-moodle'
import { moodleConPlanPago } from '@/lib/puede-exportar'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { EXPORTAR_MOODLE as T } from '@/lib/textos'

/** L43 · C560: en el plan gratis, la opción dice que es de un plan pago. */
afterEach(cleanup)

const datos = (permite: boolean, materias: number[] = []) =>
  ({ plan: { permiteImprimirYMoodle: permite }, renovar: null, sinPlan: { materias, grupos: [] } }) as unknown as PlanDelPanel

describe('moodleConPlanPago', () => {
  it('solo cuando el plan no lo permite y la materia no es de un curso del instituto', () => {
    expect(moodleConPlanPago(datos(false), 7)).toBe(true)
    expect(moodleConPlanPago(datos(false, [7]), 7)).toBe(false)
    expect(moodleConPlanPago(datos(true), 7)).toBe(false)
    expect(moodleConPlanPago(null, 7)).toBe(false)
  })
})

describe('el menú de Exportar a Moodle', () => {
  const abrir = async (conPlanPago: boolean) => {
    render(<ExportarMoodle onExportar={vi.fn()} conPlanPago={conPlanPago} />)
    await userEvent.click(screen.getByRole('button', { name: T.boton }))
    return screen.getAllByRole('menuitem')
  }
  it('con plan gratis, cada opción lo dice', async () => {
    for (const item of await abrir(true)) expect(item.textContent).toContain(T.conPlanPago)
  })
  it('con plan pago no dice nada', async () => {
    for (const item of await abrir(false)) expect(item.textContent).not.toContain(T.conPlanPago)
  })
})
