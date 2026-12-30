import { describe, expect, it } from 'vitest'
import { motivoConsignaMultiple, pideMasDeUnValor } from './consigna-multiple'

describe('K3 · una consigna, una respuesta', () => {
  it('la consigna real de la Unidad V: media y mediana', () => {
    const real =
      'Dada la serie de datos sobre la cantidad de libros leídos por un grupo de alumnos: 2, 3, 3, 5, 7. Calcule la media aritmética y la mediana de este conjunto de datos.'
    expect(motivoConsignaMultiple(real)).toBe('dos_medidas')
    expect(pideMasDeUnValor({ type: 'numeric', question: real })).toBe(true)
  })

  it('dos medidas unidas por "y"', () => {
    expect(motivoConsignaMultiple('Calculá el perímetro y el área de un rectángulo de 3 cm por 4 cm.')).toBe('dos_medidas')
    expect(motivoConsignaMultiple('Determiná el MCD y el MCM de 12 y 18.')).toBe('dos_medidas')
    expect(motivoConsignaMultiple('¿Cuál es la moda y la mediana de 1, 2, 2, 3?')).toBe('dos_medidas')
    expect(motivoConsignaMultiple('Hallá la media de los datos y también la moda.')).toBe('dos_medidas')
  })

  it('dos preguntas en una', () => {
    expect(motivoConsignaMultiple('Juan tiene 12 figuritas y regala 5. ¿Cuántas le quedan? ¿Y cuántas tendría si comprara 3 más?')).toBe('dos_preguntas')
  })

  it('una enumeración de lo que hay que calcular', () => {
    expect(motivoConsignaMultiple('Dado el triángulo de lados 3, 4 y 5, calcule a) el perímetro b) el área.')).toBe('enumeracion')
    expect(motivoConsignaMultiple('Resolvé: 1) 2 + 3 2) 4 · 5')).toBe('enumeracion')
  })

  it('no toca consignas que piden un solo valor', () => {
    expect(motivoConsignaMultiple('Calculá la media de 2, 3, 5 y 6.')).toBeNull()
    expect(motivoConsignaMultiple('Calculá el área sabiendo que la base y la altura miden 3 cm y 4 cm.')).toBeNull()
    expect(motivoConsignaMultiple('¿Cuál es el área de un rectángulo de base 3 y altura 4?')).toBeNull()
    expect(motivoConsignaMultiple('Si $x + y = 5$ y $x - y = 1$, ¿cuánto vale $x$?')).toBeNull()
    expect(motivoConsignaMultiple('Calculá la suma de 3/4 y 1/2.')).toBeNull()
    expect(motivoConsignaMultiple('Simplifique la fracción 42/56 hasta su expresión irreducible.')).toBeNull()
  })

  it('sólo aplica a las de un casillero', () => {
    const doble = 'Calculá el perímetro y el área de un cuadrado de lado 2.'
    expect(pideMasDeUnValor({ type: 'short_answer', question: doble })).toBe(true)
    expect(pideMasDeUnValor({ type: 'multiple_choice', question: doble })).toBe(false)
    expect(pideMasDeUnValor({ type: 'true_false', question: doble })).toBe(false)
  })
})

/** ux84-4 · La 86 del banco de staging: «como fracción irreducible y su valor decimal con coma», dos respuestas y un solo casillero. */
describe('ux84-4 · dos resultados en un casillero', () => {
  const NO_PASAN = [
    'Expresá la probabilidad como fracción irreducible y su valor decimal con coma.',
    'Escribí 6/8 como fracción irreducible y también como porcentaje.',
    'Calculá $\\frac{3}{4} - \\frac{1}{8}$ y expresalo en forma de fracción y en decimal.',
    'Indicá la razón como fracción y su porcentaje.',
    'Calculá la pendiente y su valor decimal.',
    'Resolvé la ecuación y también indicá el conjunto solución.',
    'Calculá la distancia recorrida y también cuánto tardó.',
    'La ecuación $x^2 = 9$ tiene dos soluciones: escribí ambas.',
    'Hallá las raíces de la función e indicá ambos valores.',
    '¿Cuáles son ambas soluciones de la ecuación?',
    'Calculá la velocidad en los dos tramos y respondé con ambos resultados.',
    'Resolvé el sistema y respondé con ambas.',
    // «entre» ya cerrado antes del «y su…»: son dos respuestas.
    'Calculá la razón entre varones y mujeres como fracción irreducible y su valor decimal.',
    'Calculá la diferencia entre 3/4 y 1/8 como fracción y su porcentaje.',
  ]
  const PASAN = [
    '¿Cuál es el MCD de ambos números?',
    'Calculá la suma de ambos resultados.',
    'Dos ciclistas salen a la vez y ambos van a 20 km/h. ¿A qué distancia están a la hora?',
    'Expresá 3/4 como número decimal.',
    'Simplificá la fracción 42/56 y expresá el resultado como fracción irreducible.',
    'Calculá la suma entre un número y su valor absoluto si el número es -3.',
    'Sumá 2,5 y su opuesto.',
    'La base mide 3 cm y también la altura. Calculá el área.',
    'Si la fracción 1/2 y su porcentaje representan lo mismo, ¿qué porcentaje es?',
    'Escribí en notación científica el número 45.000.',
    // L66 · «su…» es el segundo término de la cuenta, no una segunda respuesta.
    'Calculá la diferencia entre el precio de lista y su porcentaje de descuento.',
    'Calculá la suma entre 0,4 y su expresión fraccionaria reducida.',
    '¿Cuál es la suma entre un número, 40, y su porcentaje del 10 %?',
    'Hallá el producto entre 0,25 y su forma fraccionaria.',
    'Determiná el cociente entre un número y su decimal periódico.',
    'Calculá la razón entre el sueldo y su porcentaje de aumento.',
    // L66 · «con ambos» datos del problema.
    'Calculá con ambos dados la probabilidad de sumar 7.',
    'Calculá con ambas monedas la probabilidad de sacar dos caras.',
  ]

  it('no pasan', () => {
    for (const consigna of NO_PASAN) {
      for (const type of ['numeric', 'short_answer']) expect(pideMasDeUnValor({ type, question: consigna }), consigna).toBe(true)
    }
  })

  it('pasan', () => {
    for (const consigna of PASAN) expect(motivoConsignaMultiple(consigna), consigna).toBeNull()
  })

  it('en opción múltiple no aplica: la opción trae las dos formas juntas', () => {
    expect(pideMasDeUnValor({ type: 'multiple_choice', question: NO_PASAN[0] })).toBe(false)
  })
})
