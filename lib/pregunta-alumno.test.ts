import { describe, expect, it } from 'vitest'
import type { Question } from '@/lib/types'
import { base, preguntasDeEjemplo } from '@/lib/pregunta-alumno.ejemplos'
import { preguntaParaElAlumno } from '@/lib/pregunta-alumno'
import { seleccionAlEspacioCompleto } from '@/lib/seleccion-alumno'
import { barajarFijo, respuestasDelEmparejamiento } from '@/lib/tipos-moodle'

const porId = (id: string) => preguntasDeEjemplo.find((q) => q.id === id)!
const publica = (id: string) => preguntaParaElAlumno(porId(id)) as unknown as Record<string, unknown>

/** Ninguna de estas marcas puede aparecer en lo que se le manda al alumno. */
const MARCAS_PROHIBIDAS = [
  'LA EXPLICACION SECRETA',
  'NOTA DEL DOCENTE',
  'RESPUESTA-ACEPTADA',
  'FORMULA-SECRETA',
  '777.5',
  '4242.5',
  'correctAnswer',
  'correctAnswers',
  'acceptedAnswers":["',
  'tolerance',
  'rejectionNote',
  'plantilla',
]

describe('preguntaParaElAlumno (AL0)', () => {
  it.each(preguntasDeEjemplo.map((q) => [q.type + ' · ' + q.id, q.id] as const))('%s no lleva nada que delate la respuesta', (_nombre, id) => {
    const texto = JSON.stringify(preguntaParaElAlumno(porId(id)))
    for (const marca of MARCAS_PROHIBIDAS) expect(texto, `"${marca}" viaja al alumno`).not.toContain(marca)
  })

  it('conserva lo mínimo para dibujar el campo (id, tipo, enunciado, opciones en su orden)', () => {
    const mc = publica('mc')
    expect(mc).toMatchObject({ id: 'mc', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B', 'C', 'D'], explanation: '' })
    expect(publica('mr')).toMatchObject({ type: 'multiple_response', options: ['a', 'b', 'c', 'd'] })
    expect(publica('mw')).toMatchObject({ type: 'missing_word', text: 'La [[1]] falta', options: ['x', 'y', 'z'] })
    expect(publica('es')).toMatchObject({ type: 'essay', rubrica: [{ criterio: 'Claridad' }] })
  })

  it('verdadero/falso no lleva la correcta', () => {
    expect(publica('tf')).not.toHaveProperty('correctAnswer')
  })

  it('numérica: sin valor ni tolerancia; de la fracción sólo que se responde con fracción', () => {
    expect(publica('nu')).not.toHaveProperty('correctAnswer')
    expect(publica('nu')).not.toHaveProperty('tolerance')
    const nf = publica('nf')
    expect(nf).not.toHaveProperty('correctAnswer')
    expect(nf.fraccion).toBeTruthy()
    expect(JSON.stringify(nf.fraccion)).not.toMatch(/3|4/)
    expect(nf).toMatchObject({ admiteMixto: true, exigeIrreducible: true })
  })

  it('respuesta corta: sin respuestas aceptadas', () => {
    expect(publica('sa').acceptedAnswers).toEqual([])
  })

  it('emparejamiento: los elementos de la izquierda, sin pareja, y las respuestas aparte y mezcladas', () => {
    const ma = preguntaParaElAlumno(porId('ma')) as Extract<Question, { type: 'matching' }>
    expect(ma.pairs.map((p) => p.left)).toEqual(['IZQ-1', 'IZQ-2', 'IZQ-3'])
    expect(ma.pairs.every((p) => p.right === '')).toBe(true)
    // El campo sigue ofreciendo las mismas respuestas (las de los pares y el distractor).
    expect(respuestasDelEmparejamiento(ma).sort()).toEqual(['DER-1', 'DER-2', 'DER-3', 'DER-EXTRA'])
  })

  it('ordenamiento: los mismos elementos, ya no en el orden correcto', () => {
    const or = preguntaParaElAlumno(porId('or')) as Extract<Question, { type: 'ordering' }>
    expect([...or.items].sort()).toEqual(['CUARTO', 'PRIMERO', 'SEGUNDO', 'TERCERO'])
    expect(or.items).not.toEqual(['PRIMERO', 'SEGUNDO', 'TERCERO', 'CUARTO'])
    // Siempre igual para la misma pregunta (el servidor lo reconstruye al corregir).
    expect((preguntaParaElAlumno(porId('or')) as typeof or).items).toEqual(or.items)
  })

  it('huecos: las palabras mezcladas, la correcta de cada hueco ya no va primero', () => {
    for (const id of ['gs', 'dd']) {
      const completa = porId(id) as Extract<Question, { type: 'gapselect' | 'ddwtos' }>
      const pub = preguntaParaElAlumno(completa) as typeof completa
      expect([...pub.choices].sort()).toEqual([...completa.choices].sort())
      expect(pub.choices).not.toEqual(completa.choices)
      expect(pub.text).toBe(completa.text)
    }
  })

  it('calculada: sin fórmula, plantilla, valores ni resultado', () => {
    const ca = publica('ca')
    expect(Object.keys(ca).sort()).toEqual(['explanation', 'id', 'question', 'topic', 'topicName', 'type'])
  })

  it('un tipo desconocido sólo lleva el enunciado', () => {
    const rara = { ...base, id: 'x', type: 'otra_cosa', question: 'Enunciado', correctAnswer: 9 } as unknown as Question
    expect(JSON.stringify(preguntaParaElAlumno(rara))).not.toContain('correctAnswer')
  })
})

describe('seleccionAlEspacioCompleto', () => {
  it('ordenamiento: el orden que dejó el alumno sobre la lista mezclada, llevado a la lista de la base', () => {
    const completa = porId('or') as Extract<Question, { type: 'ordering' }>
    const pub = preguntaParaElAlumno(completa) as typeof completa
    // El alumno deja la lista mezclada en el orden correcto: PRIMERO, SEGUNDO, TERCERO, CUARTO.
    const ordenCorrecto = completa.items.map((t) => pub.items.indexOf(t))
    const sel = seleccionAlEspacioCompleto(pub, completa, { type: 'ordering', value: ordenCorrecto })
    expect(sel).toEqual({ type: 'ordering', value: [0, 1, 2, 3] })
  })

  it('huecos: cada hueco apunta a la palabra de la base', () => {
    const completa = porId('gs') as Extract<Question, { type: 'gapselect' | 'ddwtos' }>
    const pub = preguntaParaElAlumno(completa) as typeof completa
    const sel = seleccionAlEspacioCompleto(pub, completa, { type: 'gapselect', value: [pub.choices.indexOf('H-UNO'), null, pub.choices.indexOf('H-EXTRA')] })
    expect(sel).toEqual({ type: 'gapselect', value: [0, null, 3] })
  })

  it('el resto de los tipos no cambia', () => {
    const sel = { type: 'multiple_choice', value: 1 } as const
    expect(seleccionAlEspacioCompleto(preguntaParaElAlumno(porId('mc')), porId('mc'), sel)).toBe(sel)
  })
})

describe('el barajado no se puede repetir desde afuera (AL0)', () => {
  it('barajar con el id de la pregunta (la semilla pública de antes) no devuelve el orden de la base ni el que se entregó', () => {
    const or = porId('or') as Extract<Question, { type: 'ordering' }>
    const entregado = (preguntaParaElAlumno(or) as typeof or).items
    for (const semilla of [or.id, `${or.id}:o`, `${or.id}:m`, `${or.id}:g`]) {
      const repetido = barajarFijo(or.items, semilla)
      expect(repetido, semilla).not.toEqual(or.items)
      expect(repetido, semilla).not.toEqual(entregado)
    }
    const gs = porId('gs') as Extract<Question, { type: 'gapselect' | 'ddwtos' }>
    const palabras = (preguntaParaElAlumno(gs) as typeof gs).choices
    expect(barajarFijo(gs.choices, `${gs.id}:g`)).not.toEqual(palabras)
  })

  it('depende del secreto del servidor, no sólo del id', () => {
    const or = porId('or')
    const antes = JSON.stringify(preguntaParaElAlumno(or))
    const guardado = process.env.AUTH_SECRET
    process.env.AUTH_SECRET = 'otro-secreto-distinto'
    try {
      expect(JSON.stringify(preguntaParaElAlumno(or))).not.toBe(antes)
    } finally {
      if (guardado === undefined) delete process.env.AUTH_SECRET
      else process.env.AUTH_SECRET = guardado
    }
  })
})

describe('preguntaParaElAlumno · marcas del banco (BB1)', () => {
  it('una marca `revisar` no llega al alumno', () => {
    const q = { ...base, id: 'q1', type: 'true_false', question: 'x', correctAnswer: true, revisar: { motivo: 'verificador_dice_mal' } } as unknown as Question
    expect(JSON.stringify(preguntaParaElAlumno(q))).not.toContain('revisar')
  })
})
