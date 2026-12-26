import { describe, expect, it } from 'vitest'
import {
  cuerpoDeGeneracion,
  cuerpoDelBorrador,
  cuerpoParaAgregarUna,
  estadoDeLaPantalla,
  firmaDeLasPreguntas,
  leerBorradorCreado,
  paraLaPantalla,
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

describe('BM2k · nombreSugeridoDeLaTarea', () => {
  it('LS273b: nunca pasa de 120 caracteres, ni con materia larga ni con el « (n)» de repetido', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    const materia = 'M'.repeat(200)
    const uno = nombreSugeridoDeLaTarea(materia, ['Tema'], '10/12/2026')
    expect(uno.length).toBeLessThanOrEqual(120)
    const dos = nombreSugeridoDeLaTarea(materia, ['Tema'], '10/12/2026', [uno])
    expect(dos.length).toBeLessThanOrEqual(120)
    expect(dos).not.toBe(uno)
    expect(dos).toMatch(/\(2\)$/)
  })

  it('«{materia} · {tema principal} · {día/mes}»: el primer tema, corto', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    expect(nombreSugeridoDeLaTarea('Lengua', ['Figuras retóricas: metáfora y comparación', 'El narrador'], '10/12/2026')).toBe('Lengua · Figuras retóricas y 1 tema más · 10/12')
    expect(nombreSugeridoDeLaTarea('Lengua', ['Figuras retóricas'], '10/12/2026')).toBe('Lengua · Figuras retóricas · 10/12')
    expect(nombreSugeridoDeLaTarea('Historia', ['Causas', 'El Cabildo', 'La Junta'], '22/12/2026')).toBe('Historia · Causas y 2 temas más · 22/12')
    expect(nombreSugeridoDeLaTarea('Lengua', ['T'.repeat(60)], '6/12')).toBe(`Lengua · ${'T'.repeat(40)} · 6/12`)
  })
  it('temas que se acortan igual cuentan una vez', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    expect(nombreSugeridoDeLaTarea('Lengua', ['Verbos: regulares', 'verbos: irregulares'], '10/12/2026')).toBe('Lengua · Verbos · 10/12')
    expect(nombreSugeridoDeLaTarea('Lengua', ['Verbos: a', 'Verbos: b', 'Sujeto'], '10/12/2026')).toBe('Lengua · Verbos y 1 tema más · 10/12')
  })
  it('sin temas, «preguntas»', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    expect(nombreSugeridoDeLaTarea('Lengua', [], '10/12/2026')).toBe('Lengua · preguntas · 10/12')
  })
  it('si ya existe una igual ese día, suma (2), (3)… sin distinguir mayúsculas', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    const uno = nombreSugeridoDeLaTarea('Lengua', ['Verbos'], '10/12/2026', ['Otra', 'LENGUA · verbos · 10/12'])
    expect(uno).toBe('Lengua · Verbos · 10/12 (2)')
    expect(nombreSugeridoDeLaTarea('Lengua', ['Verbos'], '10/12/2026', ['Lengua · Verbos · 10/12', uno])).toBe('Lengua · Verbos · 10/12 (3)')
    expect(nombreSugeridoDeLaTarea('Lengua', ['Verbos'], '11/12/2026', ['Lengua · Verbos · 10/12'])).toBe('Lengua · Verbos · 11/12')
  })
})

describe('CE6 · nombre sugerido para un alumno', () => {
  it('«Para {nombre} · {temas} · {día/mes}»', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    expect(nombreSugeridoDeLaTarea('Matemática', ['Ecuaciones', 'Fracciones', 'Otro'], '20/12/2026', [], 'Bruno')).toBe('Para Bruno · Ecuaciones y Fracciones · 20/12')
    expect(nombreSugeridoDeLaTarea('Matemática', [], '20/12/2026', [], 'Bruno')).toBe('Para Bruno · preguntas · 20/12')
  })
  it('repetido suma (2) y nunca pasa de 120', async () => {
    const { nombreSugeridoDeLaTarea } = await import('./revision-en-vivo')
    expect(nombreSugeridoDeLaTarea('M', ['Ecuaciones'], '20/12/2026', ['Para Bruno · Ecuaciones · 20/12'], 'Bruno')).toBe('Para Bruno · Ecuaciones · 20/12 (2)')
    expect(nombreSugeridoDeLaTarea('M', ['T'.repeat(60)], '20/12/2026', [], 'N'.repeat(200)).length).toBeLessThanOrEqual(120)
  })
})
