import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/lib/store'
import { armarBorrador, evaluarBorrador, inicioSinLaPausa, reconciliarBorrador } from '@/lib/borrador-cuestionario'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** CC1 · Las preguntas llegan por stream: el cuestionario abre con la primera y suma las demás. */
const config = { subject: 'autodidacta-7', subjectName: 'Matemática', topics: [], mode: 'practico', questionCount: 4 } as unknown as QuizConfig
const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `Pregunta ${id}`, explanation: 'x', options: ['a', 'b'], correctAnswer: 0 }) as Question
const quiz = () => useAppStore.getState().currentQuiz

afterEach(() => useAppStore.getState().resetQuiz())

describe('store · agregarPreguntas y ajustarTotal', () => {
  it('abre con la primera y recuerda el total esperado', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4 })
    expect(quiz().questions.map((x) => x.id)).toEqual(['a'])
    expect(quiz().totalEsperado).toBe(4)
    expect(useAppStore.getState().activeView).toBe('quiz')
  })

  it('sin opciones (o con todas a la vista) no hay total esperado: como siempre', () => {
    useAppStore.getState().startQuiz(config, [q('a'), q('b')])
    expect(quiz().totalEsperado).toBeUndefined()
    useAppStore.getState().startQuiz(config, [q('a'), q('b')], { totalEsperado: 2 })
    expect(quiz().totalEsperado).toBeUndefined()
  })

  it('suma las que llegan, en orden de llegada, sin repetir ids', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4 })
    expect(useAppStore.getState().agregarPreguntas(config, [q('b')])).toBe(true)
    useAppStore.getState().agregarPreguntas(config, [q('b'), q('c')])
    expect(quiz().questions.map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(quiz().totalEsperado).toBe(4)
  })

  it('no suma a un cuestionario que ya no es el abierto (salió o empezó otro) y avisa con false', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4 })
    useAppStore.getState().resetQuiz()
    expect(useAppStore.getState().agregarPreguntas(config, [q('b')])).toBe(false)
    expect(quiz().questions).toEqual([])
    const otra = { ...config }
    useAppStore.getState().startQuiz(otra, [q('z')], { totalEsperado: 3 })
    expect(useAppStore.getState().agregarPreguntas(config, [q('b')])).toBe(false)
    expect(quiz().questions.map((x) => x.id)).toEqual(['z'])
  })

  it('no suma cuando ya se ve el resultado', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4 })
    useAppStore.getState().setActiveView('results')
    expect(useAppStore.getState().agregarPreguntas(config, [q('b')])).toBe(false)
  })

  it('el total se ajusta a lo que llegó (fin o corte) y el cuestionario queda completo', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4 })
    useAppStore.getState().agregarPreguntas(config, [q('b')])
    useAppStore.getState().ajustarTotal(config)
    expect(quiz().totalEsperado).toBeUndefined()
    expect(quiz().questions).toHaveLength(2)
  })

  it('un total mayor que lo llegado se conserva; uno menor nunca baja de lo que ya hay', () => {
    useAppStore.getState().startQuiz(config, [q('a'), q('b')], { totalEsperado: 5 })
    useAppStore.getState().ajustarTotal(config, 4)
    expect(quiz().totalEsperado).toBe(4)
    useAppStore.getState().ajustarTotal(config, 1)
    expect(quiz().totalEsperado).toBeUndefined()
  })

  it('ajustarTotal de otro cuestionario no toca el abierto', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4 })
    useAppStore.getState().ajustarTotal({ ...config })
    expect(quiz().totalEsperado).toBe(4)
  })
})

describe('retomar el borrador con una lista parcial', () => {
  const respuesta = (id: string): Answer => ({ questionId: id, type: 'multiple_choice', selectedAnswer: 0, correctAnswer: 0, isCorrect: true, questionText: id, topic: 't1', topicName: 'T' }) as unknown as Answer

  it('el borrador guarda las que llegaron y se puede retomar con el resto sin esperar', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4 })
    useAppStore.getState().agregarPreguntas(config, [q('b')])
    useAppStore.getState().answerQuestion(respuesta('a'))
    const { questions, answers, currentIndex, startedAt } = quiz()
    const borrador = armarBorrador({ config, questions, answers, currentIndex: 1, startedAt }, { ahora: new Date() })
    expect(borrador?.ordenDePreguntas).toEqual(['a', 'b'])
    expect(evaluarBorrador(borrador!, { ahora: new Date() }).valido).toBe(true)

    const r = reconciliarBorrador(borrador!)
    expect(r.questions.map((x) => x.id)).toEqual(['a', 'b'])
    expect(r.currentIndex).toBe(1)
    expect(r.completo).toBe(false)

    useAppStore.getState().retomarQuiz({ config, questions: r.questions, answers: r.answers, currentIndex: r.currentIndex, startedAt })
    expect(quiz().totalEsperado).toBeUndefined()
    expect(quiz().questions).toHaveLength(2)
    expect(currentIndex).toBe(0)
  })
})

describe('abortar la lectura del stream al abandonar el cuestionario', () => {
  const abierto = () => {
    const alAbandonar = vi.fn()
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 4, alAbandonar })
    return alAbandonar
  }

  it('resetQuiz aborta de inmediato', () => {
    const f = abierto()
    useAppStore.getState().resetQuiz()
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('un startQuiz nuevo aborta el anterior', () => {
    const f = abierto()
    useAppStore.getState().startQuiz({ ...config }, [q('z')])
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('salir del cuestionario o ver el resultado también aborta; seguir en el cuestionario no', () => {
    const f = abierto()
    useAppStore.getState().setActiveView('quiz')
    expect(f).not.toHaveBeenCalled()
    useAppStore.getState().setActiveView('results')
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('si el stream terminó solo (ajustarTotal), ya no hay nada que abortar', () => {
    const f = abierto()
    useAppStore.getState().ajustarTotal(config)
    useAppStore.getState().resetQuiz()
    expect(f).not.toHaveBeenCalled()
  })

  it('una pregunta que llega con la pantalla ya cerrada no se suma', () => {
    abierto()
    useAppStore.getState().setActiveView('dashboard')
    expect(useAppStore.getState().agregarPreguntas(config, [q('b')])).toBe(false)
  })
})

describe('borrador guardado con el stream vivo', () => {
  const resp = { questionId: 'a', type: 'multiple_choice', selectedAnswer: 0, correctAnswer: 0, isCorrect: true, questionText: 'a', topic: 't1', topicName: 'T' } as unknown as Answer

  it('guarda el total esperado y, al retomar, el cuestionario sigue con las guardadas y lo sabe', () => {
    const b = armarBorrador({ config, questions: [q('a'), q('b')], answers: [resp], currentIndex: 1, startedAt: null, totalEsperado: 5 }, { ahora: new Date() })!
    expect(b.totalEsperado).toBe(5)
    const r = reconciliarBorrador(b)
    useAppStore.getState().retomarQuiz({ config, questions: r.questions, answers: r.answers, currentIndex: r.currentIndex, startedAt: null, retomadoDe: b.totalEsperado })
    expect(quiz().totalEsperado).toBeUndefined()
    expect(quiz().retomadoDe).toBe(5)
    expect(quiz().questions).toHaveLength(2)
  })

  it('sin stream pendiente (todas llegaron) no guarda total', () => {
    const b = armarBorrador({ config, questions: [q('a')], answers: [resp], currentIndex: 0, startedAt: null, totalEsperado: 1 }, { ahora: new Date() })!
    expect(b.totalEsperado).toBeUndefined()
  })
})

describe('CD5 · el borrador guarda lo pedido', () => {
  const resp = { questionId: 'a', type: 'multiple_choice', selectedAnswer: 0, correctAnswer: 0, isCorrect: true, questionText: 'a', topic: 't1', topicName: 'T' } as unknown as Answer

  it('lo guarda, lo restaura al retomar y tolera borradores viejos sin el campo', () => {
    const b = armarBorrador({ config, questions: [q('a'), q('b')], answers: [resp], currentIndex: 1, startedAt: null, pedidas: 10 }, { ahora: new Date() })!
    expect(b.pedidas).toBe(10)
    expect(evaluarBorrador(b, { ahora: new Date() }).valido).toBe(true)
    const r = reconciliarBorrador(b)
    useAppStore.getState().retomarQuiz({ config, questions: r.questions, answers: r.answers, currentIndex: r.currentIndex, startedAt: null, pedidas: b.pedidas })
    expect(quiz().pedidas).toBe(10)

    const viejo = armarBorrador({ config, questions: [q('a')], answers: [resp], currentIndex: 0, startedAt: null }, { ahora: new Date() })!
    expect(viejo.pedidas).toBeUndefined()
    useAppStore.getState().retomarQuiz({ config, questions: [q('a')], answers: [resp], currentIndex: 0, startedAt: null })
    expect(quiz().pedidas).toBeUndefined()
  })
})

describe('borrador guardado durante la pausa del reloj', () => {
  const resp = { questionId: 'a', type: 'multiple_choice', selectedAnswer: 0, correctAnswer: 0, isCorrect: true, questionText: 'a', topic: 't1', topicName: 'T' } as unknown as Answer

  it('trae el inicio ya corrido lo que lleva la espera, así al retomar no cuenta en contra', () => {
    const inicio = '2027-02-01T12:00:00.000Z'
    const ahora = new Date('2027-02-01T12:01:00.000Z')
    const b = armarBorrador({ config, questions: [q('a')], answers: [resp], currentIndex: 0, startedAt: inicio, totalEsperado: 3, pausadoDesde: ahora.getTime() - 20_000 }, { ahora })!
    expect(b.startedAt).toBe('2027-02-01T12:00:20.000Z')
  })

  it('sin pausa, el inicio queda como está', () => {
    expect(inicioSinLaPausa('2027-02-01T12:00:00.000Z', undefined, new Date())).toBe('2027-02-01T12:00:00.000Z')
    expect(inicioSinLaPausa(null, 5, new Date())).toBeNull()
  })
})

describe('CD5 · el stream cortado recuerda cuántas se pidieron', () => {
  it('guarda lo pedido al abrir y lo conserva al terminar con menos (ajustarTotal borra el total esperado, no lo pedido)', () => {
    useAppStore.getState().startQuiz(config, [q('a')], { totalEsperado: 10 })
    useAppStore.getState().agregarPreguntas(config, [q('b')])
    useAppStore.getState().ajustarTotal(config)
    expect(quiz().totalEsperado).toBeUndefined()
    expect(quiz().vinoPorStream).toBe(true)
    expect(quiz().pedidas).toBe(10)
    expect(quiz().questions).toHaveLength(2)
  })

  it('sin stream no hay pedidas', () => {
    useAppStore.getState().startQuiz(config, [q('a'), q('b')])
    expect(quiz().pedidas).toBeUndefined()
  })
})
