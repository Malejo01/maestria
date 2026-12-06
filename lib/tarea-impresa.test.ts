import { describe, expect, it } from 'vitest'
import { armarTareaImpresa } from '@/lib/tarea-impresa'

const mc = { type: 'multiple_choice', question: '¿Par?', options: ['3', '8', '5'], correctAnswer: 1 }
const vf = { type: 'true_false', question: '2 es par', correctAnswer: true }
const num = { type: 'numeric', question: '6 x 7', correctAnswer: 42, tolerance: 0 }
const sa = { type: 'short_answer', question: 'Capital', acceptedAnswers: ['Lima'] }
const mr = { type: 'multiple_response', question: 'Pares', options: ['1', '2', '4'], correctAnswers: [1, 2] }
const ma = { type: 'matching', question: 'Uní', pairs: [{ left: 'a', right: '1' }, { left: 'b', right: '2' }, { left: 'c', right: '3' }] }
const or = { type: 'ordering', question: 'Ordená', items: ['uno', 'dos', 'tres'] }
const ga = { type: 'gapselect', question: 'Completá', text: 'El [[1]] y el [[2]]', choices: ['sol', 'mar'] }
const es = { type: 'essay', question: 'Explicá', rubrica: [{ criterio: 'Claridad' }] }

describe('armarTareaImpresa (AP2)', () => {
  const hoja = armarTareaImpresa([mc, vf, num, sa, mr, ma, or, ga, es], 'tarea-1')

  it('numera como la app: 1..n en el orden guardado', () => {
    expect(hoja.map((p) => p.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(hoja.map((p) => p.enunciado)[0]).toBe('¿Par?')
    expect(hoja[2].enunciado).toBe('6 x 7')
  })

  it('no baraja las opciones ni el orden', () => {
    expect(hoja[0].papel).toEqual({ forma: 'opciones', opciones: ['3', '8', '5'], varias: false })
    expect(hoja[0].correcta).toBe('B. 8')
  })

  it('la clave por tipo', () => {
    expect(hoja[1].correcta).toBe('Verdadero')
    expect(hoja[2].correcta).toContain('42')
    expect(hoja[2].papel.forma).toBe('desarrollo')
    expect(hoja[3].correcta).toBe('Lima')
    expect(hoja[4].papel).toMatchObject({ forma: 'opciones', varias: true })
    expect(hoja[4].correcta).toBeTruthy()
    expect(hoja[8].papel).toEqual({ forma: 'ensayo', criterios: ['Claridad'] })
  })

  it('unir, ordenar y huecos: la clave coincide con lo que se ve y no queda en el orden correcto', () => {
    const u = hoja[5]
    if (u.papel.forma !== 'unir') throw new Error('unir')
    u.correcta.split(' · ').forEach((par, i) => {
      const l = par.split(' → ')[1]
      expect(u.papel.forma === 'unir' && u.papel.derecha['ABCDEFGHIJ'.indexOf(l)]).toBe(String(i + 1))
    })
    const o = hoja[6]
    if (o.papel.forma !== 'ordenar') throw new Error('ordenar')
    expect(o.papel.pasos).not.toEqual(['uno', 'dos', 'tres'])
    expect(o.correcta.split(' → ').map((l) => o.papel.forma === 'ordenar' && o.papel.pasos['ABCDEFGHIJ'.indexOf(l)])).toEqual(['uno', 'dos', 'tres'])
    expect(hoja[7].correcta).toBe('(1) sol · (2) mar')
  })

  it('es estable con la misma semilla', () => {
    expect(armarTareaImpresa([ma, or], 's')).toEqual(armarTareaImpresa([ma, or], 's'))
  })
})

describe('AP5 · clave de respuesta abierta', () => {
  it('con varias formas aceptadas, la primera y el aviso', () => {
    const hoja = armarTareaImpresa([{ type: 'short_answer', question: 'Capital', acceptedAnswers: ['Lima', 'lima', 'Ciudad de Lima'] }], 's')
    expect(hoja[0].correcta).toBe('Lima (y otras formas equivalentes)')
  })
})
