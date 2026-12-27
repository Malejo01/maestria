import { describe, expect, it } from 'vitest'
import { nombresDelTemario, temaVisible } from './tema-en-temario'
import { armarTemas, temasFlojosDe, temasParaArmarle, temasSegunElTemario } from './alumnos-docente'
import { temasDeLasErradas, armarPreguntasErradas } from './preguntas-erradas'

const temario = nombresDelTemario([{ id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Fracciones: suma y resta' }] }])

describe('L14-a · tema fuera del temario', () => {
  it('se muestra como «Sin tema»; el del temario queda; sin temario no se toca', () => {
    expect(temaVisible('Importadas', temario)).toBe('Sin tema')
    expect(temaVisible('Fracciones: suma y resta', temario)).toBe('Fracciones: suma y resta')
    expect(temaVisible('Importadas', [])).toBe('Importadas')
  })

  it('junta los de afuera en una fila y no los manda a armar ni a la familia', () => {
    const filas = armarTemas([
      { tema: 'Importadas', correctas: 0, calificadas: 3 },
      { tema: 'Otra', correctas: 1, calificadas: 3 },
      { tema: 'Fracciones: suma y resta', correctas: 0, calificadas: 5 },
    ])
    const vistos = temasSegunElTemario(filas, temario)
    expect(vistos.find((t) => t.tema === 'Sin tema')).toMatchObject({ correctas: 1, calificadas: 6, estado: 'flojo' })
    expect(temasParaArmarle(vistos)).toEqual(['Fracciones: suma y resta'])
    expect(temasFlojosDe(vistos)).toEqual(['Fracciones: suma y resta'])
  })

  it('en lo que erró dice «Sin tema» y ese no viaja en temas=', () => {
    const cuestionario = { quizId: 1, materiaId: 1, preguntas: [{ question: 'Uno' }], temario }
    const erradas = armarPreguntasErradas(
      [{ id: 1, question_index: 0, question_text: 'Uno', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: 0, correct_answer: 1, topic_name: 'Importadas' }],
      cuestionario,
    )
    expect(erradas[0].tema).toBe('Sin tema')
    expect(temasDeLasErradas(erradas)).toEqual([])
  })
})
