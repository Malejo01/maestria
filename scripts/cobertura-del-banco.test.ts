import { describe, expect, it } from 'vitest'
import { cobertura, informe, leer, type FilaDeBanco, type FilaDePrograma } from './cobertura-del-banco'
import { soloLectura } from './medir-banco-del-programa'
import type { Sql } from './lib/db-target'

const programa: FilaDePrograma = {
  id: 1, nombre: 'Matemática I', estado: 'publicado', institucion_id: 3, area: 'matematica',
  temario: [{ name: 'Funciones', topics: [{ name: 'Dominio' }, { name: 'Imagen' }, { name: 'Rectas' }] }],
}

const ENUNCIADOS = [
  'Marcá el dominio de la función racional del primer ejemplo.',
  '¿Qué intervalo queda excluido al tomar la raíz cuadrada?',
  'Elegí la afirmación verdadera sobre funciones logarítmicas.',
  '¿Cuál de estos gráficos representa una función inyectiva?',
  'Identificá la asíntota vertical en la expresión dada.',
  '¿Qué pasa con el denominador cuando la variable vale cero?',
  'Seleccioná el conjunto de salida de una parábola hacia arriba.',
  'Reconocé cuál relación no puede llamarse función.',
  '¿Dónde corta el eje de las ordenadas una exponencial?',
  'Indicá qué condición exige un cociente para existir.',
]

let id = 0
const pregunta = (tema: string, i: number, tipo = 'multiple_choice'): FilaDeBanco => ({
  id: ++id, programa_id: 1, tema_clave: tema, tipo,
  pregunta: { type: tipo, question: ENUNCIADOS[i], options: ['uno', 'dos', 'tres', 'cuatro'], correctAnswer: 1, explanation: 'Porque sí.' },
})

describe('cobertura del banco', () => {
  const stock = [
    ...Array.from({ length: 10 }, (_, i) => pregunta('dominio', i)),
    ...Array.from({ length: 6 }, (_, i) => pregunta('imagen', i)),
    pregunta('rectas', 0),
    pregunta('rectas', 0), // el mismo enunciado: la práctica no lo repite
    pregunta('rectas', 1, 'short_answer'), // sin pase no hay respuesta corta
  ]
  const [p] = cobertura([programa], stock)

  it('cuenta lo que la práctica serviría y qué pasa con 5 y con 10', () => {
    expect(p.unidades[0].temas).toEqual([
      { tema: 'Dominio', sirven: 10, de5: 'banco', de10: 'banco' },
      { tema: 'Imagen', sirven: 6, de5: 'banco', de10: 'corta' },
      { tema: 'Rectas', sirven: 1, de5: 'ia', de10: 'ia' },
    ])
    expect(p.unidades[0].sirven).toBe(17)
  })

  it('un tema del temario sin banco aparece en cero; sin instituto, todo va a la IA', () => {
    expect(cobertura([programa], [])[0].unidades[0].temas[0]).toEqual({ tema: 'Dominio', sirven: 0, de5: 'ia', de10: 'ia' })
    expect(cobertura([{ ...programa, institucion_id: null }], stock)[0].unidades[0].temas[0]).toMatchObject({ sirven: 10, de5: 'ia' })
  })

  it('el informe no lleva enunciados', () => {
    const texto = informe(cobertura([programa], stock))
    expect(texto).toContain('Rectas')
    expect(texto).not.toContain('asíntota')
  })

  it('solo lee, en transacción de solo lectura', async () => {
    const vistas: string[] = []
    const modos: unknown[] = []
    const sql = Object.assign((partes: TemplateStringsArray) => vistas.push(partes.join('?')), {
      transaction: async (_: unknown, o: unknown) => (modos.push(o), [[]]),
    }) as unknown as Sql
    await leer(soloLectura(sql))
    expect(vistas).toHaveLength(2)
    expect(vistas.every((v) => /^\s*SELECT\b/.test(v))).toBe(true)
    expect(modos).toEqual([{ readOnly: true }, { readOnly: true }])
    // El nombre de un borrador pedido desde la app lo escribe la persona: solo se leen los publicados (catálogo).
    expect(vistas[0]).toContain("estado = 'publicado'")
  })
})
