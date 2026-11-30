import { describe, expect, it } from 'vitest'
import { nombreCortoDeUnidad, tituloDePractica } from './reparto-practica'

/** AD3 · El nombre de la unidad en el título de una práctica: corto, sin cortar palabras a la mitad. */
describe('nombreCortoDeUnidad', () => {
  it('un nombre corto queda como está', () => {
    expect(nombreCortoDeUnidad('Ecuaciones')).toBe('Ecuaciones')
    expect(nombreCortoDeUnidad('Unidad 1: Números racionales')).toBe('Unidad 1: Números racionales')
  })

  it('corta en el primer «(»: «Reflexión sobre la lengua (sistema, norma y uso) y los textos»', () => {
    expect(nombreCortoDeUnidad('Reflexión sobre la lengua (sistema, norma y uso) y los textos')).toBe('Reflexión sobre la lengua')
  })

  it('un «:» entre los primeros 12 caracteres es el de «Unidad II:»: no se corta ahí', () => {
    expect(nombreCortoDeUnidad('Unidad II: Ecuaciones')).toBe('Unidad II: Ecuaciones')
  })

  it('un «:» más adentro sí corta (el subtítulo sobra)', () => {
    expect(nombreCortoDeUnidad('Trigonometría básica: razones, identidades y problemas')).toBe('Trigonometría básica')
  })

  it('el borde del «:»: en el carácter 12 no corta; en el 13 sí', () => {
    // «Unidad uno: » → el «:» está en el índice 10; «Unidad doble: x» → en el 12.
    expect(nombreCortoDeUnidad('Unidad doble: x')).toBe('Unidad doble: x')
    expect(nombreCortoDeUnidad('Unidad triple: x')).toBe('Unidad triple')
  })

  it('con «(» y «:» corta en el que viene primero', () => {
    expect(nombreCortoDeUnidad('Funciones (lineal y cuadrática): gráficos')).toBe('Funciones')
    expect(nombreCortoDeUnidad('Estadística descriptiva: medidas (media, mediana)')).toBe('Estadística descriptiva')
  })

  it('un «(» al principio no se usa para cortar (quedaría vacío)', () => {
    expect(nombreCortoDeUnidad('(Anexo) Geometría')).toBe('(Anexo) Geometría')
  })

  it('más de 40 caracteres: corta en la última palabra que entra y suma «…»', () => {
    const corto = nombreCortoDeUnidad('Unidad II: Ecuaciones e inecuaciones lineales con una incógnita y más')
    expect(corto).toBe('Unidad II: Ecuaciones e inecuaciones…')
    expect(corto.length).toBeLessThanOrEqual(40)
  })

  it('exactamente 40 caracteres no se toca; 41 sí', () => {
    const cuarenta = 'a'.repeat(9) + ' ' + 'b'.repeat(30)
    expect(cuarenta).toHaveLength(40)
    expect(nombreCortoDeUnidad(cuarenta)).toBe(cuarenta)
    const cuarentaYUno = cuarenta + 'c'
    expect(nombreCortoDeUnidad(cuarentaYUno)).toBe('aaaaaaaaa…')
  })

  it('una sola palabra enorme se corta igual, sin romper', () => {
    const resultado = nombreCortoDeUnidad('x'.repeat(100))
    expect(resultado).toBe(`${'x'.repeat(39)}…`)
    expect(resultado).toHaveLength(40)
  })

  it('el largo es un parámetro', () => {
    expect(nombreCortoDeUnidad('Ecuaciones lineales y sistemas', 15)).toBe('Ecuaciones…')
  })

  it('espacios repetidos y de los bordes se acomodan', () => {
    expect(nombreCortoDeUnidad('  Ecuaciones   lineales  ')).toBe('Ecuaciones lineales')
    expect(nombreCortoDeUnidad('Ecuaciones\nlineales')).toBe('Ecuaciones lineales')
  })

  it('los separadores del final se recortan antes y después del corte', () => {
    expect(nombreCortoDeUnidad('Álgebra, (parte uno)')).toBe('Álgebra')
    expect(nombreCortoDeUnidad('Álgebra - ')).toBe('Álgebra')
    expect(nombreCortoDeUnidad('Álgebra y funciones, geometría analítica y estadística.')).toBe('Álgebra y funciones, geometría…')
  })

  it('vacío: vacío, sin romper', () => {
    expect(nombreCortoDeUnidad('')).toBe('')
    expect(nombreCortoDeUnidad('   ')).toBe('')
  })

  it('nunca pasa del largo, con cualquier texto', () => {
    for (const texto of ['a b c d e f g h i j k l m n o p q r s t u v w x y z', 'Lengua y literatura: el cuento, la novela y el ensayo en el siglo XX', 'ñandú '.repeat(30)]) {
      expect(nombreCortoDeUnidad(texto).length).toBeLessThanOrEqual(40)
    }
  })
})

describe('tituloDePractica', () => {
  it('«Práctica · » más la unidad', () => {
    expect(tituloDePractica('Ecuaciones')).toBe('Práctica · Ecuaciones')
  })

  it('con una unidad larga la abrevia', () => {
    expect(tituloDePractica('Reflexión sobre la lengua (sistema, norma y uso) y los textos')).toBe('Práctica · Reflexión sobre la lengua')
    expect(tituloDePractica('Unidad II: Ecuaciones e inecuaciones lineales con una incógnita y más')).toBe('Práctica · Unidad II: Ecuaciones e inecuaciones…')
  })

  it('«Otros temas» (los que no son de ninguna unidad) también', () => {
    expect(tituloDePractica('Otros temas')).toBe('Práctica · Otros temas')
  })

  it('empieza por «Práctica», así se distingue de un «Diagnóstico»', () => {
    expect(tituloDePractica('Unidad 1: Números racionales').startsWith('Práctica')).toBe(true)
  })
})
