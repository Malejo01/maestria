import { describe, expect, it } from 'vitest'
import type { Question } from '@/lib/types'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import { preguntaParaElAlumno } from '@/lib/pregunta-alumno'
import { preguntasDeEjemplo } from '@/lib/pregunta-alumno.ejemplos'
import { corregirCortaLocal, corregirDeterminista, recalcularIntento, seleccionCompleta, seleccionValida } from '@/lib/corregir-servidor'
import { firmarVeredicto, leerVeredicto } from '@/lib/veredicto-corta'

const q = (id: string) => preguntasDeEjemplo.find((p) => p.id === id)!

/** Corrige lo que mandaría el navegador (sobre la pregunta del alumno). */
const corregir = (id: string, sel: AnswerSelection) => {
  const p = q(id)
  expect(seleccionValida(p, sel), 'la selección tendría que ser válida').toBe(true)
  return corregirDeterminista(p, seleccionCompleta(p, sel))
}

describe('corregirDeterminista (AL0)', () => {
  it('opción múltiple, verdadero/falso y palabra faltante', () => {
    expect(corregir('mc', { type: 'multiple_choice', value: 2 })).toBe(true)
    expect(corregir('mc', { type: 'multiple_choice', value: 0 })).toBe(false)
    expect(corregir('tf', { type: 'true_false', value: true })).toBe(true)
    expect(corregir('tf', { type: 'true_false', value: false })).toBe(false)
    expect(corregir('mw', { type: 'missing_word', value: 1 })).toBe(true)
    expect(corregir('mw', { type: 'missing_word', value: 2 })).toBe(false)
  })

  it('numérica (con tolerancia y con fracción) y calculada', () => {
    expect(corregir('nu', { type: 'numeric', value: 777.5, texto: '777,5' })).toBe(true)
    expect(corregir('nu', { type: 'numeric', value: 777.6, texto: '777,6' })).toBe(true) // dentro de la tolerancia
    expect(corregir('nu', { type: 'numeric', value: 800, texto: '800' })).toBe(false)
    expect(corregir('nf', { type: 'numeric', value: 0.75, texto: '3/4' })).toBe(true)
    expect(corregir('nf', { type: 'numeric', value: 0.75, texto: '6/8' })).toBe(false) // pide la irreducible
    expect(corregir('ca', { type: 'calculated', value: 4242.5, texto: '4242,5' })).toBe(true)
    expect(corregir('ca', { type: 'calculated', value: 1, texto: '1' })).toBe(false)
  })

  it('varias correctas: todo o nada', () => {
    expect(corregir('mr', { type: 'multiple_response', value: [3, 0] })).toBe(true)
    expect(corregir('mr', { type: 'multiple_response', value: [0] })).toBe(false)
    expect(corregir('mr', { type: 'multiple_response', value: [0, 1, 3] })).toBe(false)
  })

  it('emparejamiento: cada elemento con su pareja', () => {
    expect(corregir('ma', { type: 'matching', value: ['DER-1', 'DER-2', 'DER-3'] })).toBe(true)
    expect(corregir('ma', { type: 'matching', value: ['DER-2', 'DER-1', 'DER-3'] })).toBe(false)
    expect(corregir('ma', { type: 'matching', value: ['DER-1', 'DER-2', null] })).toBe(false)
  })

  it('ordenamiento: lo que el alumno ve mezclado, corregido contra el orden de la base', () => {
    const pub = preguntaParaElAlumno(q('or')) as Extract<Question, { type: 'ordering' }>
    const ordenado = ['PRIMERO', 'SEGUNDO', 'TERCERO', 'CUARTO'].map((t) => pub.items.indexOf(t))
    expect(corregir('or', { type: 'ordering', value: ordenado })).toBe(true)
    // Lo que se le mostró al empezar (sin tocar nada) es incorrecto.
    expect(corregir('or', { type: 'ordering', value: [0, 1, 2, 3] })).toBe(false)
  })

  it('huecos (seleccionar y arrastrar): la palabra de cada hueco, sobre la lista mezclada', () => {
    for (const [id, tipo, palabras] of [
      ['gs', 'gapselect', ['H-UNO', 'H-DOS', 'H-TRES']],
      ['dd', 'ddwtos', ['W-UNO', 'W-DOS', 'W-TRES']],
    ] as const) {
      const pub = preguntaParaElAlumno(q(id)) as Extract<Question, { type: 'gapselect' | 'ddwtos' }>
      expect(corregir(id, { type: tipo, value: palabras.map((p) => pub.choices.indexOf(p)) })).toBe(true)
      expect(corregir(id, { type: tipo, value: [...palabras].reverse().map((p) => pub.choices.indexOf(p)) })).toBe(false)
      expect(corregir(id, { type: tipo, value: [null, null, null] })).toBe(false)
    }
  })

  it('respuesta corta y ensayo no se corrigen acá', () => {
    expect(corregirDeterminista(q('sa'), { type: 'short_answer', value: 'RESPUESTA-ACEPTADA-1' })).toBe(null)
    expect(corregirDeterminista(q('es'), { type: 'essay', value: 'texto' })).toBe(null)
  })
})

describe('seleccionValida (lo que viene del navegador no es de fiar)', () => {
  it('rechaza el tipo equivocado, índices fuera de rango y largos que no corresponden', () => {
    expect(seleccionValida(q('mc'), { type: 'true_false', value: true })).toBe(false)
    expect(seleccionValida(q('mc'), { type: 'multiple_choice', value: 9 })).toBe(false)
    expect(seleccionValida(q('mc'), { type: 'multiple_choice', value: -1 })).toBe(false)
    expect(seleccionValida(q('mc'), { type: 'multiple_choice', value: '2' })).toBe(false)
    expect(seleccionValida(q('ma'), { type: 'matching', value: ['x'] })).toBe(false)
    expect(seleccionValida(q('or'), { type: 'ordering', value: [0, 0, 1, 2] })).toBe(false)
    expect(seleccionValida(q('or'), { type: 'ordering', value: [0, 1, 2] })).toBe(false)
    expect(seleccionValida(q('gs'), { type: 'gapselect', value: [0, 1] })).toBe(false)
    expect(seleccionValida(q('nu'), { type: 'numeric', value: Number.NaN })).toBe(false)
    expect(seleccionValida(q('sa'), { type: 'short_answer', value: 'x'.repeat(2001) })).toBe(false)
    expect(seleccionValida(q('mc'), null)).toBe(false)
  })
})

describe('veredicto firmado de la respuesta corta', () => {
  const ctx = { userId: 'alumno-1', assignmentId: 7, questionId: 'sa', texto: 'mi respuesta' }

  it('se lee sólo para el mismo alumno, tarea, pregunta y texto', () => {
    const token = firmarVeredicto(ctx, true)
    expect(leerVeredicto(token, ctx)).toBe(true)
    expect(leerVeredicto(firmarVeredicto(ctx, false), ctx)).toBe(false)
    expect(leerVeredicto(token, { ...ctx, userId: 'alumno-2' })).toBe(null)
    expect(leerVeredicto(token, { ...ctx, assignmentId: 8 })).toBe(null)
    expect(leerVeredicto(token, { ...ctx, questionId: 'otra' })).toBe(null)
    expect(leerVeredicto(token, { ...ctx, texto: 'otra respuesta' })).toBe(null)
  })

  it('un veredicto fabricado o dado vuelta no vale', () => {
    const firma = firmarVeredicto(ctx, false).split('.')[1]
    expect(leerVeredicto(`1.${firma}`, ctx)).toBe(null)
    expect(leerVeredicto('1.abc', ctx)).toBe(null)
    expect(leerVeredicto(undefined, ctx)).toBe(null)
    expect(leerVeredicto(42, ctx)).toBe(null)
  })
})

describe('recalcularIntento: el servidor corrige, no el cliente', () => {
  const sinVeredicto = () => null

  /** Lo que mandaría un navegador tramposo: todo "correcto" y con nota 10. */
  const tramposa = (id: string, seleccionServidor: unknown) => ({
    questionId: id,
    type: q(id).type,
    isCorrect: true,
    correctAnswer: 'LO QUE DIGA EL CLIENTE',
    explanation: 'inventada',
    seleccionServidor,
  })

  it('ignora isCorrect, la respuesta correcta y la explicación que mande el cliente', () => {
    const r = recalcularIntento(
      [q('mc'), q('tf')],
      [tramposa('mc', { type: 'multiple_choice', value: 0 }), tramposa('tf', { type: 'true_false', value: true })],
      sinVeredicto,
    )
    expect(r.correctas).toBe(1)
    expect(r.nota).toBe(5)
    const mc = r.answers.find((a) => a.questionId === 'mc')!
    expect(mc.isCorrect).toBe(false)
    expect(mc).toMatchObject({ correctAnswer: 2, explanation: 'LA EXPLICACION SECRETA' })
  })

  it('sin la selección o con una inválida, esa pregunta no cuenta como respondida', () => {
    const r = recalcularIntento([q('mc'), q('tf')], [tramposa('mc', { type: 'multiple_choice', value: 99 }), { questionId: 'inexistente', isCorrect: true }], sinVeredicto)
    expect(r.answers).toHaveLength(0)
    expect(r.total).toBe(2)
  })

  it('si contestó dos veces la misma pregunta, vale la última', () => {
    const r = recalcularIntento(
      [q('mc')],
      [tramposa('mc', { type: 'multiple_choice', value: 2 }), tramposa('mc', { type: 'multiple_choice', value: 1 })],
      sinVeredicto,
    )
    expect(r.answers).toHaveLength(1)
    expect(r.correctas).toBe(0)
  })

  it('respuesta corta: la local acierta sola; la de la IA exige el veredicto firmado; sin él queda sin calificar', () => {
    const resp = (texto: string, extra = {}) => ({ questionId: 'sa', seleccionServidor: { type: 'short_answer', value: texto }, isCorrect: true, ...extra })
    const acierta = recalcularIntento([q('sa')], [resp('RESPUESTA-ACEPTADA-1')], sinVeredicto)
    expect(acierta.correctas).toBe(1)

    const conFirma = recalcularIntento([q('sa')], [resp('parafraseo')], (_r, t) => (t === 'parafraseo' ? true : null))
    expect(conFirma.correctas).toBe(1)

    const sinFirma = recalcularIntento([q('sa')], [resp('parafraseo', { veredicto: '1.inventado' })], sinVeredicto)
    expect(sinFirma.correctas).toBe(0)
    expect(sinFirma.sinCalificar).toBe(1)
    expect(sinFirma.answers[0].gradingStatus).toBe('ungraded')

    const dadoVuelta = recalcularIntento([q('sa')], [resp('parafraseo')], () => false)
    expect(dadoVuelta.correctas).toBe(0)
    expect(dadoVuelta.sinCalificar).toBe(0)
    expect(dadoVuelta.answers[0].isCorrect).toBe(false)
  })

  it('BO3 · la corta que corrigió la IA lleva su corrección y su motivo; la local, no; la sin calificar, tampoco', () => {
    const resp = (texto: string) => ({ questionId: 'sa', seleccionServidor: { type: 'short_answer', value: texto } })
    const porIa = recalcularIntento([q('sa')], [resp('parafraseo')], () => false, new Map(), new Map([['sa', 'Te faltó el signo.']]))
    expect(porIa.answers[0]).toMatchObject({ isCorrect: false, correccionIa: { isCorrect: false, feedback: 'Te faltó el signo.' } })
    // Sin motivo guardado (sin la 070): la marca está igual, con el motivo en null.
    const sinMotivo = recalcularIntento([q('sa')], [resp('parafraseo')], () => true)
    expect(sinMotivo.answers[0]).toMatchObject({ correccionIa: { isCorrect: true, feedback: null } })
    // La resuelve la corrección local: no hay corrección de la IA que revisar.
    const local = recalcularIntento([q('sa')], [resp('RESPUESTA-ACEPTADA-1')], () => null)
    expect(local.answers[0]).not.toHaveProperty('correccionIa')
    // La IA no corrió: sin calificar y sin corrección.
    const sin = recalcularIntento([q('sa')], [resp('parafraseo')], () => null)
    expect(sin.answers[0]).not.toHaveProperty('correccionIa')
  })

  it('ensayo: queda sin calificar y no entra en la nota', () => {
    const r = recalcularIntento(
      [q('es'), q('mc')],
      [{ questionId: 'es', seleccionServidor: { type: 'essay', value: 'Mi desarrollo' } }, tramposa('mc', { type: 'multiple_choice', value: 2 })],
      sinVeredicto,
    )
    expect(r.sinCalificar).toBe(1)
    expect(r.nota).toBe(10)
  })

  it('ordenamiento y huecos se interpretan sobre la lista mezclada que vio el alumno', () => {
    const or = preguntaParaElAlumno(q('or')) as Extract<Question, { type: 'ordering' }>
    const ordenado = ['PRIMERO', 'SEGUNDO', 'TERCERO', 'CUARTO'].map((t) => or.items.indexOf(t))
    const gs = preguntaParaElAlumno(q('gs')) as Extract<Question, { type: 'gapselect' | 'ddwtos' }>
    const r = recalcularIntento(
      [q('or'), q('gs')],
      [
        { questionId: 'or', seleccionServidor: { type: 'ordering', value: ordenado } },
        { questionId: 'gs', seleccionServidor: { type: 'gapselect', value: ['H-UNO', 'H-DOS', 'H-TRES'].map((t) => gs.choices.indexOf(t)) } },
      ],
      sinVeredicto,
    )
    expect(r.correctas).toBe(2)
    // Lo que se guarda tiene el orden de la base.
    expect(r.answers.find((a) => a.questionId === 'or')).toMatchObject({ items: ['PRIMERO', 'SEGUNDO', 'TERCERO', 'CUARTO'], selectedOrder: [0, 1, 2, 3] })
  })

  it('ataque: sin seleccionServidor, ordenamiento y huecos con [0..n-1] no cuentan como acertados', () => {
    const r = recalcularIntento(
      [q('or'), q('gs'), q('dd')],
      [
        { questionId: 'or', selectedOrder: [0, 1, 2, 3], isCorrect: true },
        { questionId: 'gs', selectedChoices: [0, 1, 2], isCorrect: true },
        { questionId: 'dd', selectedChoices: [0, 1, 2], isCorrect: true },
      ],
      sinVeredicto,
    )
    expect(r.correctas).toBe(0)
    expect(r.sinCalificar).toBe(3)
    expect(r.answers.every((a) => a.gradingStatus === 'ungraded' && !a.isCorrect)).toBe(true)
  })

  it('una pregunta sin responder cuenta como no acertada: no se sube la nota omitiéndola', () => {
    const r = recalcularIntento(
      [q('mc'), q('tf')],
      [tramposa('mc', { type: 'multiple_choice', value: 2 }), tramposa('tf', { type: 'true_false', value: null })],
      sinVeredicto,
    )
    expect(r.correctas).toBe(1)
    expect(r.sinResponder).toBe(1)
    expect(r.nota).toBe(5)
  })

  it('lo fijado por /corregir manda sobre lo que diga el cliente', () => {
    const fijadas = new Map([['mc', { seleccion: { type: 'multiple_choice', value: 0 }, isCorrect: false }]])
    const r = recalcularIntento([q('mc')], [tramposa('mc', { type: 'multiple_choice', value: 2 })], sinVeredicto, fijadas)
    expect(r.correctas).toBe(0)
  })

  it('un navegador con la versión anterior (sin seleccionServidor) se lee de los campos de la respuesta', () => {
    const r = recalcularIntento(
      [q('mc'), q('ma')],
      [
        { questionId: 'mc', selectedAnswer: 2, isCorrect: false },
        { questionId: 'ma', selectedRights: ['DER-1', 'DER-2', 'DER-3'], isCorrect: false },
      ],
      sinVeredicto,
    )
    expect(r.correctas).toBe(2)
  })
})

describe('el secreto del servidor', () => {
  it('en producción, sin AUTH_SECRET se corta en vez de usar una clave escrita en el código', async () => {
    const { secretoDelServidor } = await import('@/lib/secreto-servidor')
    const env = process.env as Record<string, string | undefined>
    const viejo = { a: env.AUTH_SECRET, n: env.NEXTAUTH_SECRET, e: env.NODE_ENV }
    delete env.AUTH_SECRET
    delete env.NEXTAUTH_SECRET
    env.NODE_ENV = 'production'
    try {
      expect(() => secretoDelServidor()).toThrow(/AUTH_SECRET/)
      expect(() => firmarVeredicto({ userId: 'u', assignmentId: 1, questionId: 'q', texto: 't' }, true)).toThrow(/AUTH_SECRET/)
      env.AUTH_SECRET = 'uno-de-verdad'
      expect(secretoDelServidor()).toBe('uno-de-verdad')
    } finally {
      env.NODE_ENV = viejo.e
      if (viejo.a === undefined) delete env.AUTH_SECRET
      else env.AUTH_SECRET = viejo.a
      if (viejo.n !== undefined) env.NEXTAUTH_SECRET = viejo.n
    }
  })

  it('fuera de producción usa la de desarrollo', async () => {
    const { secretoDelServidor } = await import('@/lib/secreto-servidor')
    const env = process.env as Record<string, string | undefined>
    const viejo = env.AUTH_SECRET
    delete env.AUTH_SECRET
    delete env.NEXTAUTH_SECRET
    try {
      expect(secretoDelServidor().length).toBeGreaterThan(10)
    } finally {
      if (viejo !== undefined) env.AUTH_SECRET = viejo
    }
  })
})

describe('corregirCortaLocal · las dos vías incorrectas (CH4)', () => {
  const corta = (question: string, aceptadas: string[]) => ({ id: 's', type: 'short_answer', topic: 't', topicName: 'T', question, explanation: 'x', acceptedAnswers: aceptadas }) as Question
  it('«repite» y «varias» se resuelven como incorrectas y se distinguen', () => {
    expect(corregirCortaLocal(corta('¿Qué clase de palabra es «correr»?', ['verbo']), 'qué clase de palabra es correr')).toEqual({ resuelta: true, isCorrect: false, via: 'repite' })
    expect(corregirCortaLocal(corta('¿Qué río desemboca en el mar?', ['Río de la Plata']), 'Paraná, Uruguay, Río de la Plata')).toEqual({ resuelta: true, isCorrect: false, via: 'varias' })
    expect(corregirCortaLocal(corta('¿Qué río desemboca en el mar?', ['Río de la Plata']), 'Paraná, Uruguay, Bermejo')).toEqual({ resuelta: false })
  })
})
