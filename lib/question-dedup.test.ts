import { describe, expect, it } from 'vitest'
import { normalizeQuestionText, numericSignature, plantillaDePregunta, plantillasParecidas } from './question-dedup'

describe('normalizeQuestionText', () => {
  it('ignores case, LaTeX and punctuation', () => {
    expect(normalizeQuestionText('¿Cuál es el resultado de $7^2$?'))
      .toBe(normalizeQuestionText('cual es el resultado de 7 2'))
  })

  it('does NOT catch the same exercise reworded — that is what numericSignature is for', () => {
    const a = normalizeQuestionText('Si calculamos el cuadrado de 7, es decir 7², ¿qué número obtenemos?')
    const b = normalizeQuestionText('¿Cuál es el resultado de 7²?')
    expect(a).not.toBe(b)
  })
})

describe('numericSignature', () => {
  const topic = { topic: 'potenciacion', topicName: 'Potenciación' }

  it('matches the same exercise across question types', () => {
    const shortAnswer = numericSignature({
      ...topic,
      question: 'Si calculamos el cuadrado de 7, es decir 7², ¿qué número obtenemos?',
    })
    const multipleChoice = numericSignature({ ...topic, question: '¿Cuál es el resultado de 7²?' })

    expect(shortAnswer).not.toBeNull()
    expect(shortAnswer).toBe(multipleChoice)
  })

  it('treats the LaTeX and the superscript spellings as the same exercise', () => {
    expect(numericSignature({ ...topic, question: '¿Cuánto es $7^2$?' }))
      .toBe(numericSignature({ ...topic, question: '¿Cuánto es 7²?' }))
  })

  it('keeps different operations on the same numbers apart', () => {
    expect(numericSignature({ ...topic, question: '¿Cuánto es 7 + 2?' }))
      .not.toBe(numericSignature({ ...topic, question: '¿Cuánto es 7 - 2?' }))
  })

  it('keeps different numbers apart', () => {
    expect(numericSignature({ ...topic, question: '¿Cuál es el resultado de 7²?' }))
      .not.toBe(numericSignature({ ...topic, question: '¿Cuál es el resultado de 8²?' }))
  })

  it('does not collide across topics', () => {
    expect(numericSignature({ topic: 'potenciacion', question: 'Con 7 y 2' }))
      .not.toBe(numericSignature({ topic: 'fracciones', question: 'Con 7 y 2' }))
  })

  it('ignores the order the numbers appear in', () => {
    expect(numericSignature({ ...topic, question: 'Sumá 2 y 15' }))
      .toBe(numericSignature({ ...topic, question: 'Sumá 15 y 2' }))
  })

  it('returns null for a statement with no numbers', () => {
    expect(numericSignature({ ...topic, question: '¿Qué es una potencia?' })).toBeNull()
  })
})

describe('AU6b · plantillas parecidas dentro de una generación', () => {
  const MARCELA = (a: number, b: number, c: number) =>
    plantillaDePregunta({
      question: `Marcela piensa un número, lo multiplica por ${a} y al resultado le suma ${b}. Después de hacer la cuenta obtiene ${c}. ¿Qué número pensó Marcela al empezar?`,
      topic: 'ecuaciones',
      type: 'multiple_choice',
      options: [`${a}`, `${b}`, `${c}`, `${a + b}`],
      explanation: `Se resuelve restando ${b} y dividiendo por ${a}.`,
    })!

  it('agarra la plantilla real de Marcela con otros números', () => {
    expect(plantillasParecidas(MARCELA(3, 5, 20), MARCELA(4, 7, 31))).toBe(true)
  })
  it('no descarta teoría que cambia un solo término', () => {
    const f = (t: string) => plantillaDePregunta({ question: `¿Cuál de las siguientes opciones describe mejor ${t}?`, type: 'multiple_choice', options: ['A', 'B'] })
    expect(f('la fotosíntesis')).toBeNull() // muy corta para ser plantilla
    expect(f('la mitosis')).toBeNull()
  })
  it('no descarta una serie corta de áreas (base 5 cm / base 7 cm)', () => {
    const f = (n: number) => plantillaDePregunta({ question: `Calculá el área de un rectángulo de base ${n} cm y altura 3 cm.`, type: 'numeric' })
    expect(f(5)).toBeNull()
  })
  it('un enunciado largo de teoría con opciones distintas no cuenta', () => {
    const f = (t: string, o: string[]) =>
      plantillaDePregunta({ question: `En el marco de la unidad que estamos trabajando en clase, ¿cuál de las siguientes opciones describe mejor el proceso de ${t} en las células?`, type: 'multiple_choice', options: o })!
    expect(plantillasParecidas(f('mitosis', ['Se duplica el ADN', 'Se forman gametas']), f('fotosíntesis', ['Se captura luz', 'Se libera oxígeno']))).toBe(false)
  })
  it('no junta temas distintos ni aplica a short_answer o true_false', () => {
    const base = 'Marcela piensa un número, lo multiplica por 3 y al resultado le suma 5. Después de hacer la cuenta obtiene 20. ¿Qué número pensó Marcela al empezar?'
    const t = (topic: string) => plantillaDePregunta({ question: base, topic, type: 'multiple_choice', options: ['1'] })!
    expect(plantillasParecidas(t('a'), t('b'))).toBe(false)
    expect(plantillaDePregunta({ question: base, type: 'short_answer' })).toBeNull()
    expect(plantillaDePregunta({ question: base, type: 'true_false' })).toBeNull()
  })
})
