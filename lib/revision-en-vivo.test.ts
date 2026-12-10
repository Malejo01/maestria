import { describe, expect, it } from 'vitest'
import {
  cuerpoDeGeneracion,
  cuerpoDelBorrador,
  cuerpoParaAgregarUna,
  estadoDeLaPantalla,
  firmaDeLasPreguntas,
  leerBorradorCreado,
  paraLaPantalla,
  tituloDelCuestionario,
} from './revision-en-vivo'
import type { PreguntaEnVivo } from './generacion-en-vivo'
import type { Question } from './types'

const q = (n: number): Question => ({ id: `q${n}`, type: 'true_false', question: `Enunciado ${n}`, correctAnswer: true, explanation: 'x' }) as Question
const vivo = (n: number, indice: number): PreguntaEnVivo => ({ id: `v${n}`, indice, pregunta: q(n) })

describe('estado y numeración', () => {
  it('«inactivo» se ve como «generando»; el resto, igual', () => {
    expect(estadoDeLaPantalla('inactivo')).toBe('generando')
    expect(estadoDeLaPantalla('cortado')).toBe('cortado')
    expect(estadoDeLaPantalla('listo')).toBe('listo')
    expect(estadoDeLaPantalla('error')).toBe('error')
  })

  it('el número que se ve es la posición, aunque el índice del stream tenga huecos', () => {
    expect(paraLaPantalla([vivo(1, 0), vivo(2, 3)]).map((p) => p.indice)).toEqual([1, 2])
  })

  it('la firma cambia al editar una pregunta y no al reordenar claves', () => {
    const a = firmaDeLasPreguntas([vivo(1, 0)])
    expect(firmaDeLasPreguntas([vivo(1, 0)])).toBe(a)
    expect(firmaDeLasPreguntas([{ ...vivo(1, 0), pregunta: { ...q(1), question: 'otra' } as Question }])).not.toBe(a)
  })
})

describe('cuerpoDeGeneracion', () => {
  const base = { subject: 'Física', topics: [{ id: 't', name: 'Tema' }], mode: 'mixto' as const, questionCount: 8 }

  it('el mixto va en UNA llamada, con `mode` tal cual y sin tiposAGarantizar', () => {
    const c = cuerpoDeGeneracion(base)
    expect(c.mode).toBe('mixto')
    expect(c.questionCount).toBe(8)
    expect('tiposAGarantizar' in c).toBe(false)
  })

  it('las del banco no se repiten (previousQuestions) y los tipos sólo van si se pidieron', () => {
    const c = cuerpoDeGeneracion({ ...base, delBanco: [{ question: 'Del banco' }], questionTypes: ['true_false'] })
    expect(c.previousQuestions).toEqual([{ question: 'Del banco' }])
    expect(c.questionTypes).toEqual(['true_false'])
    expect('questionTypes' in cuerpoDeGeneracion(base)).toBe(false)
    expect('previousQuestions' in cuerpoDeGeneracion(base)).toBe(false)
  })

  it('el programa y el grupo se mandan sólo si hay', () => {
    expect(cuerpoDeGeneracion({ ...base, teacherProgramId: 7, classroomId: 2 })).toMatchObject({ teacherProgramId: 7, origen: 'practica-grupo' })
    const sin = cuerpoDeGeneracion(base)
    expect('teacherProgramId' in sin).toBe(false)
    expect('origen' in sin).toBe(false)
  })

  it('agregar una: pide 1 y suma lo que ya hay a lo que no se repite', () => {
    const c = cuerpoParaAgregarUna(cuerpoDeGeneracion({ ...base, delBanco: [{ question: 'B' }] }), [vivo(1, 0)])
    expect(c.questionCount).toBe(1)
    expect((c.previousQuestions as unknown[]).length).toBe(2)
  })
})

describe('el borrador', () => {
  it('se crea con borrador: true y lo que haya', () => {
    const c = cuerpoDelBorrador({ teacherProgramId: 3, titulo: 'T', materia: 'M', mode: 'teorico', topics: [], questions: [q(1)] })
    expect(c).toMatchObject({ borrador: true, questionCount: 1, status: 'saved' })
  })

  it('lee el id y si quedó como borrador; sin la 058 vuelve null y quedó listo', () => {
    expect(leerBorradorCreado({ quiz: { id: 5, borrador: 'true' } })).toEqual({ id: 5, esBorrador: true })
    expect(leerBorradorCreado({ quiz: { id: 5, borrador: null } })).toEqual({ id: 5, esBorrador: false })
    expect(leerBorradorCreado({})).toBeNull()
  })

  it('LS15 · el título es «Materia · tarea del día/mes»', () => {
    expect(tituloDelCuestionario('Física', 'mixto', '1/12/2026')).toBe('Física · tarea del 1/12')
    expect(tituloDelCuestionario('Matemática', 'teorico', '6/12')).toBe('Matemática · tarea del 6/12')
  })
})

describe('paraLaPantalla — AS0b', () => {
  it('lleva la marca «sin verificar» solo cuando viene', async () => {
    const { paraLaPantalla: aPantalla } = await import('./revision-en-vivo')
    const q = { id: 'x', type: 'true_false', question: 'p', correctAnswer: true } as never
    expect(aPantalla([{ id: 'a', indice: 0, pregunta: q, sinVerificar: true }, { id: 'b', indice: 1, pregunta: q }])).toEqual([
      { id: 'a', indice: 1, pregunta: q, sinVerificar: true },
      { id: 'b', indice: 2, pregunta: q },
    ])
  })
})

describe('BM2f · nombreSugeridoDeLaTarea', () => {
  it('«{materia} · {tipo principal} · {día/mes}»: el tipo es el más frecuente', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    const tipos = (...t: string[]) => t.map((type) => ({ type })) as never[]
    expect(nombreSugeridoDeLaTarea('Lengua', tipos('true_false', 'multiple_choice', 'multiple_choice'), '10/12/2026')).toBe('Lengua · opción múltiple · 10/12')
    expect(nombreSugeridoDeLaTarea('Lengua', tipos('true_false', 'numeric'), '6/12/2026')).toBe('Lengua · verdadero o falso · 6/12')
  })
  it('sin preguntas o con un tipo desconocido, «preguntas»', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    expect(nombreSugeridoDeLaTarea('Lengua', [], '10/12/2026')).toBe('Lengua · preguntas · 10/12')
    expect(nombreSugeridoDeLaTarea('Lengua', [{ type: 'raro' }] as never[], '10/12/2026')).toBe('Lengua · preguntas · 10/12')
  })
})
