import { describe, expect, it, vi } from 'vitest'
import { sql } from '@/lib/db'
import { leerParaImprimirGrupo } from './diagnostico-impreso-server'

vi.mock('@/lib/db', () => ({ sql: vi.fn() }))
vi.mock('@/lib/etiqueta-materia-server', () => ({ etiquetaDeMateriaDe: async () => 'Matemática' }))

describe('EQD4.1 · la hoja para imprimir la lee el alumno', () => {
  it('sin «(versión anterior)» en el título', async () => {
    vi.mocked(sql).mockResolvedValue([
      { id: 5, title: 'Diagnóstico de fracciones (versión anterior)', subject_name: 'Matemática', teacher_program_id: 1, questions: [], selected_topics: [], classroom_id: 3 },
    ] as never)
    expect((await leerParaImprimirGrupo('docente-1', 5, 3))?.titulo).toBe('Diagnóstico de fracciones')
  })
})
