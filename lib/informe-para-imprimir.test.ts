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

describe('EQB36.2 · la tabla «Tareas» de la particular cuenta lo mismo que el encabezado', () => {
  const tareas = [
    { title: 'Del grupo', submittedCount: 0 },
    { title: 'A uno', submittedCount: 1, individual: true },
    { title: 'A dos', submittedCount: 1, deVarios: true, destinatariosTotal: 2 },
    { title: 'Diagnóstico de Ana', submittedCount: 1, individual: true, tipo: 'diagnostico' },
    { title: 'Diagnóstico', submittedCount: 3, tipo: 'diagnostico' },
  ]

  it('particular: suma las sueltas, cada una sobre sus destinatarios, y deja afuera los diagnósticos', () => {
    expect(tareasParaImprimir(tareas, 4, new Date(), true)).toEqual([
      ['Del grupo', '0 de 4'],
      ['A uno', '1 de 1'],
      ['A dos', '1 de 2'],
    ])
  })

  it('curso: no cambia', () => {
    expect(tareasParaImprimir(tareas, 4)).toEqual([
      ['Del grupo', '0 de 4'],
      ['A dos', '1 de 4'],
      ['Diagnóstico', '3 de 4'],
    ])
  })
})

describe('EQC8.2 · el papel dice lo mismo que la tarjeta', () => {
  it('resta los que llegaron después del vencimiento', () => {
    expect(tareasParaImprimir([{ title: 'T', submittedCount: 2, pendingCount: 2, lateCount: 2 }], 7)).toEqual([['T', '2 de 4 · 2 entraron después del vencimiento']])
  })

  it('si solo quedan los tardíos, no dice «0 de 0»', () => {
    expect(tareasParaImprimir([{ title: 'T', submittedCount: 0, pendingCount: 0, lateCount: 2 }], 2)).toEqual([['T', '2 entraron después del vencimiento.']])
  })
})

describe('EQC8.5 · el papel usa la cuenta de la tarjeta también sin nadie tarde', () => {
  it('con la docente dentro de su grupo, «1 de 2» y no «1 de 3»', () => {
    expect(tareasParaImprimir([{ title: 'T', submittedCount: 1, pendingCount: 1 }], 3)).toEqual([['T', '1 de 2']])
  })
})

describe('EQC10.4 · el papel explica a los que llegaron tarde', () => {
  const fila = (lateCount: number, lateGuests = false) => tareasParaImprimir([{ title: 'T', submittedCount: 2, pendingCount: 2, lateCount, lateGuests }], 7)[0][1]

  it('singular, plural y «se sumó», como en la tarjeta', () => {
    expect(fila(1)).toBe('2 de 4 · 1 entró después del vencimiento')
    expect(fila(3)).toBe('2 de 4 · 3 entraron después del vencimiento')
    expect(fila(1, true)).toBe('2 de 4 · 1 se sumó después del vencimiento')
    expect(fila(2, true)).toBe('2 de 4 · 2 se sumaron después del vencimiento')
    expect(fila(0)).toBe('2 de 4')
  })
})
