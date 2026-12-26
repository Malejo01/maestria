import { describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'

/** EQB20.1 · La página pasa al informe la modalidad que ya trae el resumen del plan. */
const { resumenDelPlan } = vi.hoisted(() => ({ resumenDelPlan: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan, emailDeUsuario: async () => 'profe@example.com' }))
vi.mock('@/lib/grupo-del-docente-server', () => ({
  grupoDelDocente: async () => ({ id: 4, teacher_id: 'd1', teacher_program_id: 1, name: 'Álgebra', subject_name: 'Matemática' }),
}))
vi.mock('@/lib/etiqueta-materia-server', () => ({ etiquetaDeMateriaDe: async () => 'Matemática' }))
vi.mock('@/components/docente/grupo/informe-para-imprimir', () => ({ InformeParaImprimir: () => null }))

import Pagina from './page'

describe('imprimir el informe', () => {
  it.each(['curso', 'particular', null])('modalidad %s', async (modalidad) => {
    resumenDelPlan.mockResolvedValue({ permiteImprimirYMoodle: true, modalidad })
    const elemento = (await Pagina({ params: Promise.resolve({ id: '4' }) })) as ReactElement<{ modalidad: unknown }>
    expect(elemento.props.modalidad).toBe(modalidad)
  })
})
