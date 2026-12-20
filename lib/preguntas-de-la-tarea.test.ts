import { describe, expect, it } from 'vitest'
import { clavesValidas } from './banco-a-tarea'
import { armarMasErradas, claveDeRepaso, LARGO_DE_CONSIGNA, recortarConsigna, sinLaPreguntaCortada, TOPE_DE_MAS_ERRADAS } from './preguntas-de-la-tarea'

const fila = (user: string, idx: number, ok: boolean | null, extra: Record<string, unknown> = {}) => ({
  user_id: user,
  question_id: `q${idx}`,
  question_index: idx,
  question_text: `Consigna ${idx}`,
  question_type: 'multiple_choice',
  options: ['uno', 'dos', 'tres'],
  selected_answer: 0,
  correct_answer: 1,
  answer_payload: null,
  topic_name: `Tema ${idx}`,
  is_correct: ok,
  ...extra,
})

describe('CL3 · armarMasErradas', () => {
  it('con 4 alumnos y 3 preguntas: orden por cantidad y, a igual cantidad, por posición', () => {
    const filas = [
      // P1: erran 2 · P2: erran 3 · P3: erran 2
      ...['a', 'b', 'c', 'd'].map((u) => fila(u, 1, u === 'a' || u === 'b' ? false : true)),
      ...['a', 'b', 'c', 'd'].map((u) => fila(u, 2, u === 'd' ? true : false)),
      ...['a', 'b', 'c', 'd'].map((u) => fila(u, 3, u === 'c' || u === 'd' ? false : true)),
    ]
    const r = armarMasErradas(filas)
    expect(r.map((p) => [p.indice, p.erraron, p.de])).toEqual([[2, 3, 4], [1, 2, 4], [3, 2, 4]])
    expect(r[0].correcta).toBe('B) dos')
    expect(r[0].tema).toBe('Tema 2')
  })

  it('la que no erró nadie no aparece y el tope es 5', () => {
    const filas = [
      ...[1, 2, 3, 4, 5, 6, 7].flatMap((i) => [fila('a', i, false), fila('b', i, i === 7 ? true : false)]),
      fila('a', 8, true),
      fila('b', 8, true),
    ]
    const r = armarMasErradas(filas)
    expect(r).toHaveLength(TOPE_DE_MAS_ERRADAS)
    expect(r.some((p) => p.indice === 8)).toBe(false)
    expect(r.map((p) => p.indice)).toEqual([1, 2, 3, 4, 5])
  })

  it('con 1 alumno, vacío', () => {
    expect(armarMasErradas([fila('a', 1, false), fila('a', 2, false)])).toEqual([])
  })

  it('las sin corrección (is_correct nulo) no cuentan', () => {
    const r = armarMasErradas([fila('a', 1, null), fila('b', 1, null), fila('a', 2, false), fila('b', 2, true)])
    expect(r.map((p) => p.indice)).toEqual([2])
  })

  it('una fila vieja sin question_id usa question_index y no se mezcla con otra', () => {
    const vieja = (u: string, i: number, ok: boolean) => fila(u, i, ok, { question_id: '' })
    const r = armarMasErradas([vieja('a', 1, false), vieja('b', 1, false), vieja('a', 2, false), vieja('b', 2, true)])
    expect(r.map((p) => [p.indice, p.erraron, p.de])).toEqual([[1, 2, 2], [2, 1, 2]])
  })

  it('una fila anterior a la 013 (sin tipo ni payload) sale como opción múltiple', () => {
    const r = armarMasErradas([fila('a', 1, false, { question_type: null }), fila('b', 1, false, { question_type: null })])
    expect(r[0].correcta).toBe('B) dos')
  })

  it('una corta trae sus respuestas aceptadas y no llama a nadie', () => {
    const corta = (u: string) => fila(u, 1, false, { question_type: 'short_answer', options: [], selected_answer: null, correct_answer: null, answer_payload: { acceptedAnswers: ['París', 'paris'] } })
    expect(armarMasErradas([corta('a'), corta('b')])[0].correcta).toBe('París / paris')
  })

  it('la salida no lleva ids de alumnos', () => {
    const r = armarMasErradas([fila('alumno-secreto', 1, false), fila('otro-secreto', 1, false)])
    expect(JSON.stringify(r)).not.toMatch(/secreto|user_id/)
  })

  it('recorta la consigna larga', () => {
    const r = recortarConsigna('x'.repeat(400))
    expect(r.length).toBe(LARGO_DE_CONSIGNA)
    expect(r.endsWith('…')).toBe(true)
    expect(recortarConsigna('  corta   y   limpia ')).toBe('corta y limpia')
  })
})

describe('CL3 · sinLaPreguntaCortada', () => {
  const filas = [0, 0, 1, 1, 2].map((question_index, i) => ({ question_index, user_id: `u${i}` }))
  it('debajo del tope no toca nada', () => {
    expect(sinLaPreguntaCortada(filas, 6)).toEqual(filas)
  })
  it('en el tope descarta la última pregunta, que pudo quedar a medias', () => {
    expect(sinLaPreguntaCortada(filas, 5).map((f) => f.question_index)).toEqual([0, 0, 1, 1])
  })
})

describe('CM3 · la clave del repaso', () => {
  const filas = [fila('a', 1, false), fila('b', 1, false), fila('a', 2, false), fila('b', 2, true)]
  const cuestionario = (consigna1: string, consigna2 = 'consigna 2') => ({ quizId: 12, materiaId: 7, preguntas: [{ question: 'x' }, { question: consigna1 }, { question: consigna2 }] })

  it('con la consigna igual (aunque cambien mayúsculas, tildes o espacios) hay clave quizId:índice', () => {
    const r = armarMasErradas(filas, cuestionario('  CONSIGNA   1 ', 'Consigna 2'))
    expect(r.map((p) => p.clave)).toEqual(['12:1', '12:2'])
    expect(clavesValidas(r.map((p) => p.clave as string))).toEqual(['12:1', '12:2'])
  })
  it('con la consigna editada, esa pregunta no tiene clave y la otra sí', () => {
    const r = armarMasErradas(filas, cuestionario('Otra consigna distinta'))
    expect(r.find((p) => p.indice === 1)?.clave).toBeUndefined()
    expect(r.find((p) => p.indice === 2)?.clave).toBe('12:2')
  })
  it('sin cuestionario (ajeno o sin materia) no hay ninguna clave', () => {
    expect(armarMasErradas(filas, null).every((p) => p.clave === undefined)).toBe(true)
    expect(armarMasErradas(filas).every((p) => p.clave === undefined)).toBe(true)
  })
  it('un índice fuera del cuestionario o una pregunta sin texto no dan clave', () => {
    expect(claveDeRepaso(cuestionario('a'), 9, 'a')).toBeNull()
    expect(claveDeRepaso(cuestionario(''), 1, '')).toBeNull()
    expect(claveDeRepaso(cuestionario('a'), -1, 'a')).toBeNull()
  })
  it('la clave no lleva ids de alumnos', () => {
    expect(JSON.stringify(armarMasErradas(filas, cuestionario('consigna 1')))).not.toMatch(/"a"|"b"|user/)
  })
})
