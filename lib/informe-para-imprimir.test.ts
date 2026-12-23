import { describe, expect, it } from 'vitest'
import { descripcionDelEstado, tareasParaImprimir, temasParaImprimir } from './informe-para-imprimir'
import { ESTADO_INICIAL } from './planilla-grupo'

describe('O9 · el informe del grupo para imprimir', () => {
  it('el orden y el filtro de la planilla, en palabras (sin nada, nada)', () => {
    expect(descripcionDelEstado(ESTADO_INICIAL)).toBeNull()
    expect(descripcionDelEstado({ orden: 'promedio', dir: 'desc', filtro: 'debajo', busqueda: ' perez ' })).toBe(
      'Ordenada por promedio, de mayor a menor · Solo los que están debajo de 6 · Buscando «perez»',
    )
  })

  it('los temas flojos, del más flojo al menos', () => {
    expect(
      temasParaImprimir([
        { topicName: 'Fracciones', accuracy: 0.55, studentCount: 10 },
        { topicName: 'Inecuaciones', accuracy: 0.312, studentCount: 7 },
      ]),
    ).toEqual([
      ['Inecuaciones', '31 %', '7'],
      ['Fracciones', '55 %', '10'],
    ])
  })

  it('las tareas del grupo con cuántos las hicieron; las individuales no van', () => {
    expect(
      tareasParaImprimir(
        [
          { title: 'Práctica 1', submittedCount: 18 },
          { title: 'Diagnóstico de Ana', submittedCount: 1, individual: true },
        ],
        25,
      ),
    ).toEqual([['Práctica 1', '18 de 25']])
  })
})

describe('EQB33.2 · el informe no exagera', () => {
  const tema = (topicName: string, accuracy: number) => ({ topicName, accuracy, studentCount: 5 })

  it('«flojo» es debajo del umbral del grupo: 90 % y 60 % no entran', () => {
    expect(temasParaImprimir([tema('Alto', 0.9), tema('Justo', 0.6), tema('Bajo', 0.59)]).map((f) => f[0])).toEqual(['Bajo'])
    expect(temasParaImprimir([tema('Alto', 0.9), tema('Otro', 0.67)])).toEqual([])
  })

  it('la que todavía no abrió dice cuándo abre; la que ya abrió, cuántos la hicieron', () => {
    const ahora = new Date('2026-12-23T12:00:00-03:00')
    expect(
      tareasParaImprimir(
        [
          { title: 'Programada', submittedCount: 0, opensAt: '2026-12-25T09:00:00-03:00' },
          { title: 'Abierta', submittedCount: 0, opensAt: '2026-12-20T09:00:00-03:00' },
          { title: 'Sin fecha', submittedCount: 3, opensAt: null },
        ],
        24,
        ahora,
      ),
    ).toEqual([
      ['Programada', 'Abre el 25/12'],
      ['Abierta', '0 de 24'],
      ['Sin fecha', '3 de 24'],
    ])
  })
})
