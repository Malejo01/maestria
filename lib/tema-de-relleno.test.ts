import { describe, expect, it } from 'vitest'
import { temasDe } from './temas-seleccionados'
import { mensajeComoLeFue } from './mensajes-whatsapp'
import { deQueEs } from './compartir-tarea'

describe('EQD7.2 · el relleno «Importadas» no es un tema', () => {
  it('el que puso el importador no sale y queda la materia; uno escrito a mano, sí', () => {
    expect(temasDe([{ id: 'importada', name: 'Importadas' }])).toEqual([])
    expect(deQueEs(temasDe([{ id: 'importada', name: 'Importadas' }]), 'Matemática')).toBe('Matemática')
    expect(temasDe([{ id: 't1', name: 'Importadas' }])).toEqual(['Importadas'])
    expect(temasDe(['Importadas'])).toEqual(['Importadas'])
    expect(temasDe([{ id: 'importada', name: 'Fracciones' }])).toEqual(['Fracciones'])
  })

  it('tampoco se le pide al alumno que refuerce «Importadas»', () => {
    const texto = mensajeComoLeFue({ nombre: 'Ana', tarea: 'T', mejor: 4, reforzar: ['Importadas'] })
    expect(texto).not.toContain('Importadas')
  })
})

describe('EQD7.2 (revisión) · el relleno tampoco sale por los flojos', () => {
  it('sin otro tema, no hay «Para reforzar» ni un «seguí así»', () => {
    for (const texto of [
      mensajeComoLeFue({ nombre: 'Ana', tarea: 'T', mejor: 8, reforzar: [], flojos: ['Importadas'] }),
      mensajeComoLeFue({ nombre: 'Ana', tarea: 'T', mejor: 4, reforzar: ['Importadas'], flojos: ['Importadas'] }),
    ]) {
      expect(texto).not.toMatch(/Importadas|reforzar:|Seguí así/i)
    }
    expect(mensajeComoLeFue({ nombre: 'Ana', tarea: 'T', mejor: 8, reforzar: [], flojos: ['Importadas', 'Fracciones'] })).toContain('Fracciones')
  })
})
