import { describe, expect, it } from 'vitest'
import {
  REGLAS_DE_CLAVE,
  auditarClave,
  esNingunaOTodas,
  letraNombradaComoCorrecta,
  longitudDeLaClaveEnConjunto,
  normalizarOpcion,
  sesgoDePosicion,
  sonCasiIguales,
  tipoAuditable,
  type ReglaDeClave,
} from './validar-claves'

// Todo es ficticio.
const mc = (extra: Record<string, unknown> = {}) => ({
  id: 'q1',
  type: 'multiple_choice',
  topic: 't',
  topicName: 'Tema',
  question: '¿Cuánto es 2 + 2?',
  options: ['3', '4', '5', '6'],
  correctAnswer: 1,
  explanation: 'Dos más dos es cuatro.',
  ...extra,
})

const reglas = (p: unknown): ReglaDeClave[] => auditarClave(p).map((h) => h.regla)

describe('auditarClave: una pregunta correcta no tiene hallazgos', () => {
  it('opción múltiple, V/F, numérica y corta sanas', () => {
    expect(auditarClave(mc())).toEqual([])
    expect(auditarClave({ type: 'true_false', question: 'La Tierra gira.', correctAnswer: true, explanation: 'Sí.' })).toEqual([])
    expect(auditarClave({ type: 'numeric', question: '¿Cuánto es 10/4?', correctAnswer: 2.5, tolerance: 0.01, explanation: 'x' })).toEqual([])
    expect(auditarClave({ type: 'short_answer', question: '¿Capital?', acceptedAnswers: ['Lima'], explanation: 'x' })).toEqual([])
  })
})

describe('clave_fuera_de_opciones', () => {
  it('verde: la clave es un índice válido', () => {
    expect(reglas(mc({ correctAnswer: 3 }))).not.toContain('clave_fuera_de_opciones')
  })
  it('rojo: índice fuera de rango, negativo, fraccionario, texto o sin opciones', () => {
    expect(reglas(mc({ correctAnswer: 4 }))).toContain('clave_fuera_de_opciones')
    expect(reglas(mc({ correctAnswer: -1 }))).toContain('clave_fuera_de_opciones')
    expect(reglas(mc({ correctAnswer: 1.5 }))).toContain('clave_fuera_de_opciones')
    expect(reglas(mc({ correctAnswer: 'B' }))).toContain('clave_fuera_de_opciones')
    expect(reglas(mc({ options: [], correctAnswer: 0 }))).toContain('clave_fuera_de_opciones')
  })
})

describe('clave_no_unica', () => {
  it('verde: una sola correcta; multiple_response con dos', () => {
    expect(reglas(mc())).not.toContain('clave_no_unica')
    const mr = { type: 'multiple_response', question: 'Elegí las pares.', options: ['1', '2', '3', '4'], correctAnswers: [1, 3], explanation: 'x' }
    expect(reglas(mr)).not.toContain('clave_no_unica')
  })
  it('rojo: clave en lista, sin clave, o multiple_response con una sola', () => {
    expect(reglas(mc({ correctAnswer: [0, 1] }))).toContain('clave_no_unica')
    expect(reglas(mc({ correctAnswer: undefined }))).toContain('clave_no_unica')
    expect(reglas(mc({ correctAnswers: [0, 1] }))).toContain('clave_no_unica')
    expect(reglas({ type: 'multiple_response', question: 'q', options: ['a', 'b', 'c'], correctAnswers: [0], explanation: '' })).toContain('clave_no_unica')
  })
})

describe('opciones duplicadas y casi duplicadas', () => {
  it('verde: opciones distintas, también las de números cercanos', () => {
    expect(reglas(mc({ options: ['12 cm', '13 cm', '14 cm', '15 cm'], correctAnswer: 0 }))).toEqual([])
  })
  it('rojo: dos distractores iguales tras normalizar tildes, mayúsculas y punto final', () => {
    const r = reglas(mc({ options: ['3', 'Árbol.', 'arbol', '6'], correctAnswer: 0 }))
    expect(r).toContain('opciones_duplicadas')
    expect(r).not.toContain('distractor_igual_a_clave')
  })
  it('rojo: casi duplicadas (una palabra de diferencia en un texto largo)', () => {
    const largo = 'La fotosíntesis ocurre en los cloroplastos de la célula vegetal adulta'
    const r = reglas(mc({ options: [largo, largo.replace('cloroplastos', 'cloroplastoss'), 'Ocurre en la mitocondria', 'Ocurre en el núcleo'], correctAnswer: 2 }))
    expect(r).toContain('opciones_casi_duplicadas')
  })
  it('verde: el signo y el LaTeX cuentan («5» y «−5» no son iguales); una palabra distinta en una oración larga es un distractor', () => {
    expect(reglas(mc({ options: ['5', '15', '3', '−5'], correctAnswer: 0 }))).toEqual([])
    expect(reglas(mc({ options: ['$\\frac{1}{3} + \\sqrt{2}$', '$\\frac{1}{3}\\sqrt{2}$', '$2$', '$3$'], correctAnswer: 2 }))).toEqual([])
    const a = 'Todos los puntos que están a la misma distancia de los vértices del ángulo.'
    expect(reglas(mc({ options: [a, a.replace('vértices', 'lados'), 'b', 'c'], correctAnswer: 2 }))).not.toContain('opciones_casi_duplicadas')
  })
  it('sonCasiIguales: textos cortos o con otros números no cuentan', () => {
    expect(sonCasiIguales('si', 'no')).toBe(false)
    expect(sonCasiIguales('el area es 120 cm', 'el area es 130 cm')).toBe(false)
    expect(sonCasiIguales('el area del terreno es de 120 cm2', 'el area del terreno es de 120 cm 2')).toBe(true)
  })
})

describe('distractor_igual_a_clave', () => {
  it('verde: ningún distractor repite la clave', () => {
    expect(reglas(mc())).not.toContain('distractor_igual_a_clave')
  })
  it('rojo: un distractor es la clave con otra tilde', () => {
    const r = reglas(mc({ options: ['Árbol', 'Roca', 'arbol', 'Agua'], correctAnswer: 0 }))
    expect(r).toContain('distractor_igual_a_clave')
    expect(r).not.toContain('opciones_duplicadas')
  })
})

describe('ninguna_o_todas_con_otra_correcta', () => {
  it('verde: «ninguna de las anteriores» como clave y la explicación coherente', () => {
    const p = mc({ options: ['3', '5', '6', 'Ninguna de las anteriores'], correctAnswer: 3, explanation: 'Da 4, que no está entre las opciones.' })
    expect(reglas(p)).not.toContain('ninguna_o_todas_con_otra_correcta')
  })
  it('rojo: «ninguna» y «todas» juntas', () => {
    const p = mc({ options: ['3', 'Todas las anteriores', 'Ninguna de las anteriores', '4'], correctAnswer: 3 })
    expect(reglas(p)).toContain('ninguna_o_todas_con_otra_correcta')
  })
  it('rojo: la clave es «todas» y la explicación nombra a la B', () => {
    const p = mc({ options: ['3', '4', '5', 'Todas las anteriores'], correctAnswer: 3, explanation: 'La opción correcta es la B.' })
    expect(reglas(p)).toContain('ninguna_o_todas_con_otra_correcta')
  })
  it('rojo: un comodín entre varias correctas de multiple_response', () => {
    const p = { type: 'multiple_response', question: 'q', options: ['2', '4', '5', 'Todas las anteriores'], correctAnswers: [0, 3], explanation: '' }
    expect(reglas(p)).toContain('ninguna_o_todas_con_otra_correcta')
  })
  it('esNingunaOTodas reconoce las formas comunes y no una oración que lo contiene', () => {
    expect(esNingunaOTodas('Todas las anteriores')).toBe(true)
    expect(esNingunaOTodas('Ninguna de las anteriores es correcta.')).toBe(true)
    expect(esNingunaOTodas('Ambas')).toBe(true)
    expect(esNingunaOTodas('Ninguna célula tiene núcleo')).toBe(false)
  })
})

describe('verdadero_falso_clave_no_booleana', () => {
  it('verde: booleana, también false', () => {
    expect(reglas({ type: 'true_false', question: 'q', correctAnswer: false, explanation: '' })).toEqual([])
  })
  it('rojo: texto, número o ausente', () => {
    for (const correctAnswer of ['true', 1, null, undefined]) {
      expect(reglas({ type: 'true_false', question: 'q', correctAnswer, explanation: '' })).toContain('verdadero_falso_clave_no_booleana')
    }
  })
})

describe('numéricas', () => {
  const num = (extra: Record<string, unknown>) => ({ type: 'numeric', question: '¿Cuánto es 6 por 7?', correctAnswer: 42, explanation: '', ...extra })
  it('verde: número, fracción como texto legible, tolerancia razonable o ausente', () => {
    expect(reglas(num({}))).toEqual([])
    expect(reglas(num({ correctAnswer: '3/4' }))).toEqual([])
    expect(reglas(num({ tolerance: 0.5 }))).toEqual([])
    expect(reglas(num({ tolerance: 0 }))).toEqual([])
  })
  it('rojo: sin número legible', () => {
    for (const correctAnswer of ['muchos', NaN, null, undefined, Infinity]) {
      expect(reglas(num({ correctAnswer }))).toContain('numerica_sin_numero')
    }
  })
  it('rojo: tolerancia negativa, NaN o que acepta cualquier cosa', () => {
    expect(reglas(num({ tolerance: -1 }))).toContain('numerica_tolerancia_absurda')
    expect(reglas(num({ tolerance: 'mucho' }))).toContain('numerica_tolerancia_absurda')
    expect(reglas(num({ tolerance: 100 }))).toContain('numerica_tolerancia_absurda')
    expect(reglas(num({ correctAnswer: 0, tolerance: 5 }))).toContain('numerica_tolerancia_absurda')
  })
})

describe('explicacion_nombra_otra_opcion', () => {
  it('verde: nombra la misma letra, o ninguna', () => {
    expect(reglas(mc({ explanation: 'La respuesta correcta es la B porque 2+2=4.' }))).not.toContain('explicacion_nombra_otra_opcion')
    expect(reglas(mc())).not.toContain('explicacion_nombra_otra_opcion')
  })
  it('rojo: nombra otra letra', () => {
    expect(reglas(mc({ explanation: 'La respuesta correcta es la C.' }))).toContain('explicacion_nombra_otra_opcion')
    expect(reglas(mc({ explanation: 'La opción D es la correcta.' }))).toContain('explicacion_nombra_otra_opcion')
  })
  it('rojo: dice el texto de otra opción como correcta', () => {
    expect(reglas(mc({ explanation: 'La respuesta correcta es 5.' }))).toContain('explicacion_nombra_otra_opcion')
  })
  it('letraNombradaComoCorrecta ignora letras fuera de rango', () => {
    expect(letraNombradaComoCorrecta('La opción correcta es la H.', 4)).toBeNull()
    expect(letraNombradaComoCorrecta('', 4)).toBeNull()
  })
})

describe('sesgo_de_longitud (por pregunta)', () => {
  it('verde: opciones parecidas, o la correcta más larga pero por poco', () => {
    expect(reglas(mc({ options: ['Un animal', 'Una planta', 'Un mineral', 'Un hongo'], correctAnswer: 1 }))).not.toContain('sesgo_de_longitud')
    expect(reglas(mc({ options: ['Un animal', 'Una planta grande', 'Un mineral', 'Un hongo'], correctAnswer: 1 }))).not.toContain('sesgo_de_longitud')
  })
  it('rojo: la correcta es mucho más larga que todas las demás', () => {
    const p = mc({ options: ['Un animal', 'Una roca', 'Un hongo', 'Un ser vivo que produce su propio alimento usando la luz del sol'], correctAnswer: 3 })
    expect(reglas(p)).toContain('sesgo_de_longitud')
  })
})

describe('sesgoDePosicion (sobre el conjunto)', () => {
  const con = (k: number) => mc({ correctAnswer: k })
  it('vacío: sin resultados', () => {
    expect(sesgoDePosicion([])).toEqual([])
  })
  it('una pregunta: se cuenta pero no decide', () => {
    const [r] = sesgoDePosicion([con(2)])
    expect(r.n).toBe(1)
    expect(r.conteo).toEqual([0, 0, 1, 0])
    expect(r.sesgado).toBeNull()
  })
  it('muchas parejas: no sesgado', () => {
    const preguntas = Array.from({ length: 40 }, (_, i) => con(i % 4))
    const [r] = sesgoDePosicion(preguntas)
    expect(r.n).toBe(40)
    expect(r.sesgado).toBe(false)
  })
  it('muchas, casi todas en B: sesgado, y dice cuál se repite', () => {
    const preguntas = Array.from({ length: 40 }, (_, i) => con(i % 10 === 0 ? 0 : 1))
    const [r] = sesgoDePosicion(preguntas)
    expect(r.sesgado).toBe(true)
    expect(r.masRepetida).toBe(1)
  })
  it('separa por cantidad de opciones y descarta lo que no es opción múltiple', () => {
    const tres = mc({ options: ['a', 'b', 'c'], correctAnswer: 0 })
    const r = sesgoDePosicion([con(0), tres, { type: 'true_false', correctAnswer: true }, null, 'x'])
    expect(r.map((x) => x.opciones)).toEqual([3, 4])
  })
})

describe('longitudDeLaClaveEnConjunto', () => {
  it('vacío y muchas', () => {
    expect(longitudDeLaClaveEnConjunto([])).toEqual({ n: 0, masLarga: 0, esperadoPorAzar: 0 })
    const larga = mc({ options: ['a', 'b', 'c', 'la más larga'], correctAnswer: 3 })
    const r = longitudDeLaClaveEnConjunto([larga, larga, mc()])
    expect(r.n).toBe(3)
    expect(r.masLarga).toBe(2)
    expect(r.esperadoPorAzar).toBeCloseTo(0.75)
  })
})

describe('preguntas legadas (anteriores a la migración 013, sin type)', () => {
  const legada = { question: '¿2+2?', options: ['3', '4', '5'], correctAnswer: 1, explanation: 'Cuatro.' }
  it('se leen como opción múltiple', () => {
    expect(tipoAuditable(legada)).toBe('multiple_choice')
    expect(auditarClave(legada)).toEqual([])
  })
  it('una legada con clave rota se marca igual', () => {
    expect(reglas({ ...legada, correctAnswer: 9 })).toContain('clave_fuera_de_opciones')
  })
  it('una legada numérica o V/F se infiere por la clave', () => {
    expect(tipoAuditable({ question: 'q', correctAnswer: 7 })).toBe('numeric')
    expect(tipoAuditable({ question: 'q', correctAnswer: true })).toBe('true_false')
  })
  it('sin nada que mirar es una de opción múltiple vacía, no rompe', () => {
    expect(() => auditarClave({})).not.toThrow()
    expect(reglas({})).toContain('clave_fuera_de_opciones')
  })
})

describe('robustez', () => {
  it('basura de entrada no tira', () => {
    for (const x of [null, undefined, 3, 'texto', [], { options: 'no' }, { type: 'multiple_choice', options: [null, 3] }]) {
      expect(() => auditarClave(x)).not.toThrow()
    }
    expect(auditarClave(null)).toEqual([])
    expect(tipoAuditable(null)).toBeNull()
  })
  it('las demás formas de pregunta no se auditan', () => {
    expect(tipoAuditable({ type: 'matching', pairs: [] })).toBeNull()
    expect(reglas({ type: 'matching', pairs: [] })).toEqual([])
  })
  it('normalizarOpcion y la lista de reglas', () => {
    expect(normalizarOpcion('  ÁRBOL. ')).toBe('arbol')
    expect(new Set(REGLAS_DE_CLAVE).size).toBe(REGLAS_DE_CLAVE.length)
  })
})

// L13.3 (C356)
describe('corta_aceptadas_distintas', () => {
  const corta = (acceptedAnswers: unknown, extra: Record<string, unknown> = {}) => ({
    type: 'short_answer', question: '¿Cuánto es?', acceptedAnswers, explanation: '', ...extra,
  })
  it('rojo: dos números distintos, también sin type', () => {
    expect(reglas(corta(['12', '13']))).toEqual(['corta_aceptadas_distintas'])
    expect(reglas(corta(['doce', '12', '-12']))).toEqual(['corta_aceptadas_distintas'])
    expect(reglas({ question: 'q', acceptedAnswers: ['12', '13'] })).toEqual(['corta_aceptadas_distintas'])
  })
  it('verde: el mismo número escrito de distintas formas, o texto', () => {
    for (const a of [
      ['13.500', '13500'],
      ['3.000', '3000', 'tres mil'],
      ['1/4', '0,25', '0.25', '$\\frac{1}{4}$'],
      ['1/3', '0,33', '0.333'],
      ['25%', '25'],
      ['50%', '0,5'],
      ['Belgrano', 'Manuel Belgrano'],
      ['12'],
      [],
      undefined,
    ]) expect(reglas(corta(a)), JSON.stringify(a)).toEqual([])
  })
  it('verde: mismos dígitos y solo cambia coma o punto (ante la duda no dispara)', () => {
    for (const a of [['3,141', '3.141'], ['2.5', '2,5'], ['1.000', '1,000'], ['$3{,}141$', '3.141']]) {
      expect(reglas(corta(a)), JSON.stringify(a)).toEqual([])
    }
    expect(reglas(corta(['12', '13']))).toEqual(['corta_aceptadas_distintas'])
    expect(reglas(corta(['3,141', '3.141', '4']))).toEqual(['corta_aceptadas_distintas'])
  })
  it('verde: un redondeo de la otra, o la misma ×100', () => {
    for (const a of [['2,67', '2,7'], ['0,67', '0,7'], ['1/3', '0,3'], ['25', '0,25']]) {
      expect(reglas(corta(a)), JSON.stringify(a)).toEqual([])
    }
    expect(reglas(corta(['2,5', '3,5']))).toEqual(['corta_aceptadas_distintas'])
  })
  it('solo mira las cortas', () => {
    expect(reglas(mc({ acceptedAnswers: ['12', '13'] }))).not.toContain('corta_aceptadas_distintas')
  })
})

describe('explicacion_da_otro_numero', () => {
  const num = (correctAnswer: unknown, explanation: string) => ({ type: 'numeric', question: 'q', correctAnswer, explanation })
  it('rojo: numérica o corta numérica con otro número', () => {
    expect(reglas(num(7, 'Se suma, por lo que la respuesta correcta es 8.'))).toEqual(['explicacion_da_otro_numero'])
    expect(reglas(num(7, 'El resultado final es: $8$.'))).toEqual(['explicacion_da_otro_numero'])
    expect(reglas(num(7, 'La respuesta es 8 metros.'))).toEqual(['explicacion_da_otro_numero'])
    expect(reglas(num(0.75, 'El resultado es $\\frac{1}{4}$.'))).toEqual(['explicacion_da_otro_numero'])
    expect(reglas({ type: 'short_answer', question: 'q', acceptedAnswers: ['7', 'siete'], explanation: 'La respuesta es 8.' }))
      .toEqual(['explicacion_da_otro_numero'])
  })
  it('verde: coincide, o no usa esas frases', () => {
    const casos: [unknown, string][] = [
      [12, 'Como $12^2 = 144$, la raíz buscada es 12.'],
      [7.5, 'Entonces $t = 7{,}5\\,\\text{s}$'],
      [7.5, 'El resultado es $7{,}5\\,\\text{s}$.'],
      [0.75, 'La respuesta correcta es 3/4.'],
      [1500, 'El resultado es 1.500 pesos.'],
      [1500, 'La respuesta correcta es Belgrano.'],
      [42, 'El resultado es 6 · 7 = 42.'],
      [42, 'El resultado es $6 \\times 7$.'],
      [42, 'El resultado es 6 por 7.'],
      [8, 'La respuesta es 2^3.'],
      [-2, 'La respuesta es 2 o -2.'],
      [2000000, 'El resultado es 2 millones.'],
      [1.5, 'El resultado es 1 1/2.'],
      [25, 'La respuesta correcta es 25%.'],
      [1 / 3, 'El resultado es 0,33.'],
      [6, 'El resultado es 12. Se divide por dos y la respuesta final: la respuesta es 6.'],
      ['muchos', 'La respuesta es 8.'],
    ]
    for (const [k, e] of casos) expect(reglas(num(k, e)), e).not.toContain('explicacion_da_otro_numero')
  })
  it('verde: ante la duda no dispara (última frase y su oración)', () => {
    const casos: [number, string][] = [
      [4, 'El resultado es 12; luego dividimos por 3 y queda 4.'],
      [15, 'Podrías pensar que el resultado es 20, pero es 15.'],
      [1.5, 'El resultado es 1500 m, es decir 1,5 km.'],
      [25, 'La respuesta es 0,25, o sea 25 %.'],
      [0.25, 'La respuesta es 1 de cada 4.'],
      [7, 'No pienses que la respuesta es 8.'.replace('No pienses', 'Se suele creer')],
      [7, 'Ojo: no vale decir que la respuesta es 8.'],
      [7, 'La respuesta es 8. Sumando bien, la respuesta es el doble.'],
      [50, 'La respuesta es 0,5 (en %).'],
    ]
    for (const [k, e] of casos) expect(reglas(num(k, e)), e).toEqual([])
  })
  it('rojo: la última frase manda, y la negación de otra oración no la tapa', () => {
    expect(reglas(num(7, 'La respuesta es 7. Por lo tanto, la respuesta correcta es 8.'))).toEqual(['explicacion_da_otro_numero'])
    expect(reglas(num(7, 'No hay que olvidar el signo. La respuesta correcta es 8.'))).toEqual(['explicacion_da_otro_numero'])
  })
  it('verde: corta de texto y opción múltiple', () => {
    expect(reglas({ type: 'short_answer', question: 'q', acceptedAnswers: ['Belgrano'], explanation: 'La respuesta es 8.' })).toEqual([])
    expect(reglas(mc({ explanation: 'El resultado es 4.' }))).toEqual([])
  })
})

describe('tipoAuditable con las cortas (L13.3)', () => {
  it('las audita, y las reglas de antes no las miran', () => {
    const corta = { type: 'short_answer', question: 'q', acceptedAnswers: ['x'], options: ['a', 'a'], correctAnswer: 9, explanation: '' }
    expect(tipoAuditable(corta)).toBe('short_answer')
    expect(reglas(corta)).toEqual([])
  })
})

// ─── L31-b (C467) · Verdadero/falso. Todo inventado. ─────────────────────────

describe('verdadero_falso_explicacion_contradice', () => {
  const vf = (correctAnswer: boolean, explanation: string, question = 'El agua pura conduce muy bien la electricidad.') => ({ type: 'true_false', question, correctAnswer, explanation })
  const REGLA = 'verdadero_falso_explicacion_contradice'

  it.each([
    [true, 'Falso. El agua pura casi no tiene iones.'],
    [true, '**Falso**: casi no tiene iones.'],
    [true, 'Es falsa, porque casi no tiene iones.'],
    [true, 'La afirmación es falsa: casi no tiene iones.'],
    [true, 'El agua pura casi no tiene iones. Por lo tanto, la afirmación es incorrecta.'],
    [true, 'Esta afirmación no es cierta porque faltan iones.'],
    [true, 'No es cierto. Faltan iones.'],
    [false, 'Verdadero. Tiene iones libres.'],
    [false, 'La afirmación es correcta, ya que hay iones.'],
    [false, 'Hay iones libres. Entonces el enunciado es verdadero.'],
  ] as const)('frena: clave %s con «%s»', (clave, explicacion) => {
    expect(reglas(vf(clave, explicacion))).toContain(REGLA)
  })

  it.each([
    [false, 'Falso. Casi no tiene iones.'],
    [true, 'Verdadero. Tiene iones libres.'],
    [true, 'La afirmación es verdadera: no es cierto que todo líquido aísle.'],
    [false, 'La afirmación no es correcta porque faltan iones.'],
    [true, 'El cartel del laboratorio dice «Falso.» en el segundo ejemplo, y acá ocurre lo contrario.'],
    [true, 'Un alumno escribió: «la afirmación es falsa». Se equivocó, porque hay iones.'],
    [true, 'Quien diga que la afirmación es falsa, se confunde con el agua destilada.'],
    [true, 'La afirmación sería falsa si el agua fuera destilada.'],
    [true, 'La idea de que los metales aíslan es falsa, y por eso se cumple lo dicho.'],
    [true, 'No siempre pasa, y justamente eso es lo que se afirma.'],
    [true, 'Es incorrecta la creencia contraria: hay iones.'],
  ] as const)('no frena: clave %s con «%s»', (clave, explicacion) => {
    expect(reglas(vf(clave, explicacion))).not.toContain(REGLA)
  })

  it('solo mira los verdadero/falso', () => {
    expect(reglas(mc({ explanation: 'Falso.' }))).not.toContain(REGLA)
  })
})

describe('verdadero_falso_dos_afirmaciones', () => {
  const vf = (question: string) => ({ type: 'true_false', question, correctAnswer: true, explanation: 'Sí.' })
  const REGLA = 'verdadero_falso_dos_afirmaciones'

  it.each([
    'El hierro es un metal y el azufre es un gas.',
    'La célula vegetal tiene pared celular y la célula animal tiene cloroplastos.',
    'Los hongos son heterótrofos, pero las algas producen su alimento.',
    'El mercurio es líquido; el bromo es sólido.',
    'La asamblea comenzó en marzo y terminó en mayo.',
    'La planta absorbe agua y libera oxígeno.',
  ])('frena: «%s»', (q) => {
    expect(reglas(vf(q))).toContain(REGLA)
  })

  it.each([
    'El hierro es un metal.',
    'El cobre y el zinc son metales.',
    'La suma de 3 y 4 es 7.',
    'El número que es par y mayor que 2 no es primo.',
    'Si a es par y b es par, la suma es par.',
    'Cuando se calienta y se agita, el azúcar se disuelve.',
    'La Argentina es un país de clima variado y de gran extensión.',
    'La función es creciente entre 1 y 5.',
    'El agua es un compuesto formado por hidrógeno y oxígeno.',
    'La célula tiene núcleo y organelas que son específicas.',
  ])('no frena: «%s»', (q) => {
    expect(reglas(vf(q))).not.toContain(REGLA)
  })
})

describe('verdadero_falso_doble_negacion', () => {
  const vf = (question: string) => ({ type: 'true_false', question, correctAnswer: true, explanation: 'Sí.' })
  const REGLA = 'verdadero_falso_doble_negacion'

  it.each([
    'No es falso que el sol sea una estrella.',
    'El 2 no deja de ser un número primo por ser par.',
    'Los gases no dejan de ser materia.',
    'No es incorrecto afirmar que 2 es primo.',
    'No es cierto que los virus no tengan material genético.',
    'Los metales nunca dejan de no conducir.',
  ])('frena: «%s»', (q) => {
    expect(reglas(vf(q))).toContain(REGLA)
  })

  it.each([
    'No siempre un número impar es primo.',
    'En el desierto no llueve nunca.',
    'Un triángulo no tiene nunca dos ángulos rectos.',
    'La división por cero no da jamás un número real.',
    'El conjunto vacío no contiene nada.',
    'Un número primo mayor que 2 no lo divide nadie más que él y el 1.',
    'Juan no dejó de estudiar.',
    'El cero no es positivo ni negativo.',
    'El número 1 no tiene ningún divisor primo.',
    'La presión no cambia; la temperatura nunca baja de cero en la escala Kelvin.',
    'No es cierto que 4 sea primo.',
  ])('no frena: «%s»', (q) => {
    expect(reglas(vf(q))).not.toContain(REGLA)
  })
})
