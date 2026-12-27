import { describe, expect, it } from 'vitest'
import { clavesValidas } from './banco-a-tarea'
import { armarMasErradas, cuantasPorLaMitad, claveDeRepaso, LARGO_DE_CONSIGNA, recortarConsigna, sinLaPreguntaCortada, TOPE_DE_MAS_ERRADAS } from './preguntas-de-la-tarea'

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
    expect(armarMasErradas([corta('a'), corta('b')])[0].criterio).toEqual({ tipo: 'aceptadas', textos: ['París', 'paris'] })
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

describe('EQD6.1 · el recorte no parte una fórmula', () => {
  it('si el corte cae dentro de una fórmula, corta antes de ella', () => {
    expect(recortarConsigna('Cuánto es $\\frac{1}{2}+\\frac{1}{3}$ en total', 20)).toBe('Cuánto es…')
  })
  it('si la fórmula está al principio y es larga, va entera (partida se vería en crudo)', () => {
    expect(recortarConsigna('$\\frac{1}{2}+\\frac{1}{3}$ y algo más', 10)).toBe('$\\frac{1}{2}+\\frac{1}{3}$…')
  })
  it('las fórmulas que entran quedan como estaban, y el dinero sigue siendo texto', () => {
    expect(recortarConsigna('Si $x=2$, ¿cuánto es?', 40)).toBe('Si $x=2$, ¿cuánto es?')
    expect(recortarConsigna('Cuesta $500 el kilo de pan', 12)).toBe('Cuesta $500…')
  })
})

describe('EQD6.1 · cuántas se erraron mucho', () => {
  it('cuenta todas, no solo las que entran en la lista', () => {
    const filas = Array.from({ length: TOPE_DE_MAS_ERRADAS + 3 }, (_, i) => [fila('a', i, false), fila('b', i, true)]).flat()
    expect(armarMasErradas(filas)).toHaveLength(TOPE_DE_MAS_ERRADAS)
    expect(cuantasPorLaMitad(filas)).toBe(TOPE_DE_MAS_ERRADAS + 3)
    expect(cuantasPorLaMitad(filas.filter((f) => f.user_id === 'a'))).toBe(0)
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

describe('CN3 · la incorrecta más elegida', () => {
  const op = (u: string, ok: boolean, sel: number, opciones: string[], extra: Record<string, unknown> = {}) =>
    fila(u, 1, ok, { options: opciones, selected_answer: sel, correct_answer: opciones.indexOf('Lima'), ...extra })
  const A = ['Lima', 'París', 'Roma']
  const B = ['Roma', 'Lima', 'París'] // mezcladas: «París» es la C

  it('4 la erraron, 3 eligieron «París» con letras distintas y 1 «Roma»: «París», 3', () => {
    const r = armarMasErradas([op('a', false, 1, A), op('b', false, 2, B), op('c', false, 1, A), op('d', false, 0, B)])
    expect(r[0].masElegida).toEqual({ texto: 'París', veces: 3 })
    expect(r[0].erraron).toBe(4)
  })

  it('empate 2 y 2: nada', () => {
    const r = armarMasErradas([op('a', false, 1, A), op('b', false, 1, A), op('c', false, 2, A), op('d', false, 2, A)])
    expect(r[0].masElegida).toBeUndefined()
  })

  it('una sola con esa respuesta: nada', () => {
    const r = armarMasErradas([op('a', false, 1, A), op('b', false, 2, A)])
    expect(r[0].masElegida).toBeUndefined()
  })

  it('numérica con dos «12»: «12», 2', () => {
    const num = (u: string, v: number) => fila(u, 1, false, { question_type: 'numeric', options: [], selected_answer: null, correct_answer: null, answer_payload: { selectedValue: v, correctAnswer: 10 } })
    const r = armarMasErradas([num('a', 12), num('b', 12), num('c', 7)])
    expect(r[0].masElegida).toEqual({ texto: '12', veces: 2 })
  })

  it('numérica: «0,5», «.5» y «0.5» suman juntas y se muestra la primera escrita', () => {
    const num = (u: string, t: string) => fila(u, 1, false, { question_type: 'numeric', options: [], selected_answer: null, correct_answer: null, answer_payload: { selectedValue: 0.5, selectedText: t, correctAnswer: 10 } })
    const r = armarMasErradas([num('a', '0,5'), num('b', '.5'), num('c', '0.5')])
    expect(r[0].masElegida).toEqual({ texto: '0,5', veces: 3 })
  })

  it('nunca muestra la correcta como la más elegida', () => {
    const num = (u: string) => fila(u, 1, false, { question_type: 'numeric', options: [], selected_answer: null, correct_answer: null, answer_payload: { selectedValue: 10, selectedText: '10', correctAnswer: 10 } })
    const r = armarMasErradas([num('a'), num('b'), num('c')])
    expect(r[0].masElegida).toBeUndefined()
  })

  it('V/F y corta: nada', () => {
    const vf = (u: string) => fila(u, 1, false, { question_type: 'true_false', options: [], selected_answer: null, correct_answer: null, answer_payload: { selectedAnswer: true, correctAnswer: false } })
    const corta = (u: string) => fila(u, 2, false, { question_type: 'short_answer', options: [], selected_answer: null, correct_answer: null, answer_payload: { selectedText: 'x', acceptedAnswers: ['y'] } })
    const r = armarMasErradas([vf('a'), vf('b'), corta('a'), corta('b')])
    expect(r.every((p) => p.masElegida === undefined)).toBe(true)
  })

  it('una sin marca no cuenta', () => {
    const sin = (u: string) => op(u, false, 0, A, { selected_answer: null })
    const r = armarMasErradas([sin('a'), sin('b'), op('c', false, 1, A)])
    expect(r[0].masElegida).toBeUndefined()
  })

  it('palabra faltante: usa las opciones del payload', () => {
    const mw = (u: string) => fila(u, 1, false, { question_type: 'missing_word', options: [], selected_answer: null, correct_answer: null, answer_payload: { options: ['uno', 'dos', 'tres'], selectedAnswer: 2, correctAnswer: 0 } })
    expect(armarMasErradas([mw('a'), mw('b')])[0].masElegida).toEqual({ texto: 'tres', veces: 2 })
  })

  it('el texto largo queda recortado a 80 y no sale ningún id', () => {
    const largo = 'x'.repeat(200)
    const r = armarMasErradas([op('a', false, 0, [largo, 'b']), op('b', false, 0, [largo, 'b'])])
    expect(r[0].masElegida!.texto.length).toBe(80)
    expect(JSON.stringify(r)).not.toMatch(/user_id|"a"|"b"/)
  })
})

describe('CR3 · porOpcion', () => {
  const opc = (u: string, ok: boolean, elegida: number | undefined, opciones = ['A1', 'B2', 'C3', 'D4'], extra: Record<string, unknown> = {}) =>
    fila(u, 1, ok, { options: opciones, correct_answer: opciones.indexOf('A1'), selected_answer: elegida, ...extra })

  it('5 alumnos, 3 erraron (2 en B y 1 en C): A 2 correcta, B 2, C 1, D 0, en orden', () => {
    const r = armarMasErradas([opc('a', true, 0), opc('b', true, 0), opc('c', false, 1), opc('d', false, 1), opc('e', false, 2)])
    expect(r[0].porOpcion).toEqual([
      { texto: 'A1', veces: 2, correcta: true },
      { texto: 'B2', veces: 2, correcta: false },
      { texto: 'C3', veces: 1, correcta: false },
      { texto: 'D4', veces: 0, correcta: false },
    ])
    expect(r[0].sinLeer).toBeUndefined()
  })

  it('con las opciones mezcladas por alumno da lo mismo', () => {
    const mez = ['C3', 'A1', 'D4', 'B2']
    const r = armarMasErradas([
      opc('a', true, 0),
      opc('b', true, 0),
      opc('c', false, 1),
      opc('d', false, 3, mez, { correct_answer: 1 }), // B2
      opc('e', false, 0, mez, { correct_answer: 1 }), // C3
    ])
    expect(r[0].porOpcion!.map((o) => [o.texto, o.veces])).toEqual([['A1', 2], ['B2', 2], ['C3', 1], ['D4', 0]])
  })

  it('una fila vieja sin marca: sinLeer 1 y la suma cierra', () => {
    const r = armarMasErradas([opc('a', true, 0), opc('b', false, 1), opc('c', false, undefined, undefined, { selected_answer: null })])
    const p = r[0]
    expect(p.sinLeer).toBe(1)
    expect(p.porOpcion!.reduce((t, o) => t + o.veces, 0) + p.sinLeer!).toBe(p.de)
  })

  it('numérica y corta: sin porOpcion', () => {
    const num = (u: string, ok: boolean) => fila(u, 1, ok, { question_type: 'numeric', options: [], correct_answer: null, selected_answer: null, answer_payload: { selectedValue: 3 } })
    const corta = (u: string, ok: boolean) => fila(u, 2, ok, { question_type: 'short_answer', options: [], correct_answer: null, selected_answer: null })
    const r = armarMasErradas([num('a', false), num('b', true), corta('a', false), corta('b', true)])
    expect(r).toHaveLength(2)
    for (const p of r) {
      expect(p.porOpcion).toBeUndefined()
      expect(p.sinLeer).toBeUndefined()
    }
  })

  it('masElegida sigue igual y no sale ningún id ni nombre', () => {
    const r = armarMasErradas([opc('alumno-secreto-1', true, 0), opc('alumno-secreto-2', false, 1), opc('alumno-secreto-3', false, 1)])
    expect(r[0].masElegida).toEqual({ texto: 'B2', veces: 2 })
    const json = JSON.stringify(r)
    expect(json).not.toContain('alumno-secreto')
    expect(json).not.toContain('user_id')
  })
})

describe('EQB33.2 · sin respuesta única no hay «Correcta»', () => {
  const fila = (user: string, tipo: string, payload: Record<string, unknown>) => ({
    user_id: user, question_id: 'q', question_index: 0, question_text: 'Explicá', question_type: tipo, answer_payload: payload, is_correct: false,
  })
  const de = (tipo: string, payload: Record<string, unknown>) => armarMasErradas([fila('a', tipo, payload), fila('b', tipo, payload)])[0]

  it('respuesta larga (también la guardada como corta con su tipo): los criterios', () => {
    const rubrica = [{ criterio: 'Claridad' }, { criterio: 'Ejemplos' }]
    for (const r of [de('essay', { rubrica }), de('short_answer', { tipo: 'essay', rubrica })]) {
      expect(r.correcta).toBe('')
      expect(r.criterio).toEqual({ tipo: 'rubrica', textos: ['Claridad', 'Ejemplos'] })
    }
  })

  it('respuesta larga sin rúbrica: nada', () => {
    const r = de('essay', {})
    expect(r.correcta).toBe('')
    expect(r.criterio).toBeUndefined()
  })
})
