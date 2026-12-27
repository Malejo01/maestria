import { describe, expect, it } from 'vitest'
import { preguntasDeLaCopia, tituloDeCopia, listaDespuesDeGuardar, tituloDelOriginal } from './duplicar-tarea'

describe('duplicar una tarea (W2)', () => {
  it('el título de la copia no se repite', () => {
    expect(tituloDeCopia('Repaso 1', ['Repaso 1'])).toBe('Repaso 1 (copia)')
    expect(tituloDeCopia('Repaso 1', ['Repaso 1', 'Repaso 1 (copia)'])).toBe('Repaso 1 (copia 2)')
    // Duplicar una copia no apila "(copia) (copia)".
    expect(tituloDeCopia('Repaso 1 (copia)', ['Repaso 1 (copia)'])).toBe('Repaso 1 (copia 2)')
    expect(tituloDeCopia('  ', [])).toBe('Tarea (copia)')
  })
  it('las mismas preguntas, con ids en orden', () => {
    expect(preguntasDeLaCopia([{ id: 'x', question: 'a' }, null, { id: 'q9', question: 'b' }])).toEqual([
      { id: 'q1', question: 'a' },
      { id: 'q2', question: 'b' },
    ])
    expect(preguntasDeLaCopia('nada')).toEqual([])
  })
})

describe('LS273c · la copia nunca pasa de 120 caracteres', () => {
  it('un título de 120 recorta la base antes del sufijo, también en «(copia N)»', () => {
    const largo = 'a'.repeat(120)
    const uno = tituloDeCopia(largo, [])
    expect(uno.length).toBeLessThanOrEqual(120)
    expect(uno.endsWith(' (copia)')).toBe(true)
    const dos = tituloDeCopia(largo, [uno])
    expect(dos.length).toBeLessThanOrEqual(120)
    expect(dos).not.toBe(uno)
    expect(dos.endsWith(' (copia 2)')).toBe(true)
  })
})

describe('EQC12.2 · tituloDelOriginal', () => {
  it('marca el original cuando la copia conserva el nombre', () => {
    expect(tituloDelOriginal('Guía de fracciones', 'Guía de fracciones')).toBe('Guía de fracciones (versión anterior)')
  })
  it('no toca nada si la docente le cambió el nombre a la nueva', () => {
    expect(tituloDelOriginal('Guía de fracciones', 'Guía corregida')).toBeNull()
  })
  it('no repite el agregado', () => {
    expect(tituloDelOriginal('Guía (versión anterior)', 'Guía (versión anterior)')).toBeNull()
  })
  it('entra en 120 caracteres', () => {
    const largo = 'a'.repeat(120)
    const titulo = tituloDelOriginal(largo, largo)!
    expect(titulo.length).toBeLessThanOrEqual(120)
    expect(titulo.endsWith(' (versión anterior)')).toBe(true)
  })
})

describe('EQC12.2 · la lista después de guardar', () => {
  const mandadas = [{ classroomId: 7 }]
  const lista = [{ id: 1, title: 'Fracciones', mandadas }, { id: 2, title: 'Otra' }]

  it('con copia, lo mandado pasa a la copia y el original queda con su nombre nuevo y sin mandar', () => {
    const quedo = listaDespuesDeGuardar(lista, 1, { id: 9, title: 'Fracciones' }, { copiado: true, original: { id: 1, title: 'Fracciones (versión anterior)' } })
    expect(quedo).toEqual([{ id: 9, title: 'Fracciones', mandadas }, { id: 1, title: 'Fracciones (versión anterior)', mandadas: undefined }, { id: 2, title: 'Otra' }])
  })

  it('con copia y otro nombre, el original conserva el suyo pero tampoco sigue mandado', () => {
    const quedo = listaDespuesDeGuardar(lista, 1, { id: 9, title: 'Fracciones 2' }, { copiado: true })
    expect(quedo[1]).toEqual({ id: 1, title: 'Fracciones', mandadas: undefined })
  })

  it('sin copia, no pierde a quién se mandó', () => {
    expect(listaDespuesDeGuardar(lista, 1, { id: 1, title: 'Fracciones y decimales' }, { copiado: false })[0]).toEqual({ id: 1, title: 'Fracciones y decimales', mandadas })
  })
})
