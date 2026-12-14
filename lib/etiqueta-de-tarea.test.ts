import { describe, expect, it } from 'vitest'
import { etiquetasDeTareas } from './etiqueta-de-tarea'

const z = { zona: 'UTC' }
const t = (titulo: string, creada: string | null, preguntas: number | null) => ({ titulo, creada, preguntas })

describe('etiquetasDeTareas', () => {
  it('sin repetidos, el título queda igual', () => {
    expect(etiquetasDeTareas([t('Tarea A', '2026-11-19T12:00:00Z', 5), t('Tarea B', '2026-11-19T12:00:00Z', 5)], z)).toEqual(['Tarea A', 'Tarea B'])
  })

  it('con el mismo título, suma la fecha y las preguntas', () => {
    expect(etiquetasDeTareas([t('Diagnóstico integral · Lengua', '2026-11-19T12:00:00Z', 7), t('Diagnóstico integral · Lengua', '2026-11-22T12:00:00Z', 10)], z)).toEqual([
      'Diagnóstico integral · Lengua · 19/11 · 7 preguntas',
      'Diagnóstico integral · Lengua · 22/11 · 10 preguntas',
    ])
  })

  it('sólo se distinguen las repetidas; el resto queda como está', () => {
    const r = etiquetasDeTareas([t('Igual', '2026-11-19T12:00:00Z', 5), t('Otra', '2026-11-19T12:00:00Z', 5), t('Igual', '2026-11-20T12:00:00Z', 5)], z)
    expect(r[1]).toBe('Otra')
    expect(r[0]).not.toBe(r[2])
  })

  it('si la fecha y las preguntas coinciden, agrega la hora', () => {
    expect(etiquetasDeTareas([t('X', '2026-11-19T10:05:00Z', 5), t('X', '2026-11-19T15:42:00Z', 5)], z)).toEqual(['X · 19/11 10:05 · 5 preguntas', 'X · 19/11 15:42 · 5 preguntas'])
  })

  it('si coincide hasta el minuto, las numera por orden', () => {
    expect(etiquetasDeTareas([t('X', '2026-11-19T10:05:10Z', 5), t('X', '2026-11-19T10:05:40Z', 5), t('X', '2026-11-19T10:05:50Z', 5)], z)).toEqual([
      'X · 19/11 10:05 · 5 preguntas · n.º 1',
      'X · 19/11 10:05 · 5 preguntas · n.º 2',
      'X · 19/11 10:05 · 5 preguntas · n.º 3',
    ])
  })

  it('compara sin importar mayúsculas ni espacios de más', () => {
    const r = etiquetasDeTareas([t('Prueba  M1', '2026-11-19T12:00:00Z', 5), t('prueba m1 ', '2026-11-20T12:00:00Z', 5)], z)
    expect(r[0]).toContain('19/11')
    expect(r[1]).toContain('20/11')
  })

  it('sin fecha ni preguntas conocidas, igual las numera para no dejarlas iguales', () => {
    expect(etiquetasDeTareas([t('X', null, null), t('X', null, null)], z)).toEqual(['X · n.º 1', 'X · n.º 2'])
  })

  it('por defecto usa la hora de Argentina: a las 23:30 del 19 en Buenos Aires sigue siendo el 19', () => {
    const r = etiquetasDeTareas([t('X', '2026-11-20T02:30:00Z', 5), t('X', '2026-11-21T15:00:00Z', 5)])
    expect(r[0]).toContain('19/11')
    expect(r[1]).toContain('21/11')
  })

  it('compara sin tildes', () => {
    const r = etiquetasDeTareas([t('Diagnóstico', '2026-11-19T12:00:00Z', 5), t('Diagnostico', '2026-11-20T12:00:00Z', 5)], z)
    expect(r[0]).toContain('19/11')
    expect(r[1]).toContain('20/11')
  })

  it('una pregunta se dice en singular', () => {
    expect(etiquetasDeTareas([t('X', '2026-11-19T12:00:00Z', 1), t('X', '2026-11-20T12:00:00Z', 2)], z)[0]).toBe('X · 19/11 · 1 pregunta')
  })

  it('con sinPreguntas no repite la cantidad (la lista la dice abajo)', () => {
    expect(etiquetasDeTareas([t('Lengua', '2026-11-19T12:00:00Z', 5), t('Lengua', '2026-11-22T12:00:00Z', 5)], { ...z, sinPreguntas: true })).toEqual(['Lengua · 19/11', 'Lengua · 22/11'])
  })

  it('si el título ya trae el día, no lo repite: suma sólo la hora', () => {
    expect(
      etiquetasDeTareas([t('Lengua · tarea del 10/12', '2026-12-10T04:51:00Z', 5), t('Lengua · tarea del 10/12', '2026-12-10T15:20:00Z', 5)], { ...z, sinPreguntas: true }),
    ).toEqual(['Lengua · tarea del 10/12 · 04:51', 'Lengua · tarea del 10/12 · 15:20'])
  })

  it('el día del título puede venir con cero o con año', () => {
    const r = etiquetasDeTareas([t('Matemática - Ejercicios - 07/12/2026', '2026-12-07T10:00:00Z', 5), t('Matemática - Ejercicios - 07/12/2026', '2026-12-07T11:00:00Z', 5)], { ...z, sinPreguntas: true })
    expect(r).toEqual(['Matemática - Ejercicios - 07/12/2026 · 10:00', 'Matemática - Ejercicios - 07/12/2026 · 11:00'])
  })

  it('un título que no trae el día sigue sumándolo', () => {
    expect(etiquetasDeTareas([t('Lengua', '2026-12-10T12:00:00Z', 5), t('Lengua', '2026-12-11T12:00:00Z', 5)], { ...z, sinPreguntas: true })).toEqual(['Lengua · 10/12', 'Lengua · 11/12'])
  })
})
