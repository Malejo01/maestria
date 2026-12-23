import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'

/** EQB37.1b · El informe a la familia no dice «sin tareas» de quien entregó y espera corrección. */
const leerInformePublico = vi.hoisted(() => vi.fn())
vi.mock('@/lib/informe-familia-server', () => ({ leerInformePublico }))

import InformePage from './page'

const informe = (extra: Record<string, unknown>) => ({
  nombre: 'Nadia', materias: [], cuestionarios: 1, ultimaVez: null, notaDeTareas: null, porCorregir: 0,
  practica: { ejercicios: 0, mejora: null }, dominados: [], aReforzar: [], enCamino: [], proximosPasos: '',
  venceEl: '2026-12-30T00:00:00.000Z', examen: null, ...extra,
})
const dibujar = async (extra: Record<string, unknown>) => {
  leerInformePublico.mockResolvedValue(informe(extra))
  return renderToString(await InformePage({ params: Promise.resolve({ token: 't' }) }))
}

describe('EQB37.1b · informe a la familia', () => {
  it('con una tarea por corregir lo dice, en lugar de «sin tareas»', async () => {
    const html = await dibujar({ porCorregir: 1 })
    expect(html).toContain('Entregó 1 tarea; falta que su docente la corrija.')
    expect(html).not.toContain('Todavía sin tareas hechas')
  })

  it('en plural', async () => {
    expect(await dibujar({ porCorregir: 2 })).toContain('Entregó 2 tareas; falta que su docente las corrija.')
  })

  it('sin entregas, como siempre', async () => {
    expect(await dibujar({})).toContain('Todavía sin tareas hechas.')
  })
})
