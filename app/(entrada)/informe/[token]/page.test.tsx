import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'

/** EQB37.1b · El informe a la familia no dice «sin tareas» de quien entregó y espera corrección. */
const leerInformePublico = vi.hoisted(() => vi.fn())
vi.mock('@/lib/informe-familia-server', () => ({ leerInformePublico }))

import InformePage from './page'

const informe = (extra: Record<string, unknown>) => ({
  nombre: 'Nadia', materias: [], tareas: 0, practicas: 0, ultimaVez: null, notaDeTareas: null, porCorregir: 0,
  practica: { ejercicios: 0, mejora: null }, dominados: [], aReforzar: [], enCamino: [], proximosPasos: '',
  venceEl: '2026-12-30T00:00:00.000Z', examen: null, ...extra,
})
const dibujar = async (extra: Record<string, unknown>) => {
  leerInformePublico.mockResolvedValue(informe(extra))
  return renderToString(await InformePage({ params: Promise.resolve({ token: 't' }) }))
}

describe('EQH4 · las listas de temas', () => {
  it('con un tema en camino no dice «Todavía sin datos» ni nombra las listas vacías', async () => {
    const html = await dibujar({ enCamino: ['Resta de fracciones'] })
    expect(html).toContain('Lo que está trabajando')
    expect(html).not.toContain('Todavía sin datos.')
    expect(html).not.toContain('Lo que tiene que reforzar')
  })

  it('sin ningún tema, lo dice', async () => {
    expect(await dibujar({})).toContain('Todavía sin datos.')
  })
})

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

describe('EQB39.3 · «practicó» es solo para las prácticas', () => {
  const texto = async (extra: Record<string, unknown>) => (await dibujar(extra)).replaceAll('<!-- -->', '')

  it('hizo la tarea y no practicó', async () => {
    const html = await texto({ tareas: 1, notaDeTareas: 10 })
    expect(html).toContain('Hizo 1 tarea.')
    expect(html).toContain('Todavía no practicó por su cuenta.')
    expect(html).not.toContain('Practicó 1 vez')
  })

  it('las dos cosas, cada una con su cuenta', async () => {
    const html = await texto({ tareas: 2, practicas: 3, notaDeTareas: 8 })
    expect(html).toContain('Hizo 2 tareas.')
    expect(html).toContain('Practicó 3 veces.')
  })

  it('con tareas de otro período no dice «sin tareas hechas»', async () => {
    expect(await texto({ tareas: 1 })).not.toContain('Todavía sin tareas hechas')
  })

  it('con todo por corregir lo dice una sola vez', async () => {
    const html = await texto({ tareas: 1, porCorregir: 1 })
    expect(html).toContain('Entregó 1 tarea')
    expect(html).not.toContain('Hizo 1 tarea.')
  })
})

describe('EQB40.1b · la nota de tareas parcial en el informe a la familia', () => {
  const texto = async (extra: Record<string, unknown>) => (await dibujar(extra)).replaceAll('<!-- -->', '')

  it('lo dice con palabras para la familia', async () => {
    expect(await texto({ tareas: 1, notaDeTareas: 10, respuestasPorCorregir: 2 })).toContain('La nota puede cambiar: falta que su docente corrija 2 respuestas.')
    expect(await texto({ tareas: 1, notaDeTareas: 10, respuestasPorCorregir: 1 })).toContain('falta que su docente corrija 1 respuesta.')
  })
  it('completa, no dice nada', async () => {
    expect(await texto({ tareas: 1, notaDeTareas: 10 })).not.toContain('puede cambiar')
  })
})

describe('EQD1.3 · informe de quien tiene dos materias', () => {
  it('cada materia con su título y sus listas', async () => {
    const html = await dibujar({
      materias: ['Matemática', 'Física'],
      dominados: ['Funciones'], aReforzar: ['Funciones'],
      porMateria: [
        { materia: 'Matemática', dominados: ['Funciones'], aReforzar: [], enCamino: [] },
        { materia: null, dominados: [], aReforzar: ['Fracciones'], enCamino: [] },
      ],
    })
    expect(html).toMatch(/<h2[^>]*>Matemática<\/h2>/)
    expect(html).toMatch(/<h2[^>]*>Otros temas<\/h2>/)
    expect(html).toMatch(/<h3[^>]*>Lo que ya domina<\/h3>/)
    expect(html).toContain('Fracciones')
  })
})
