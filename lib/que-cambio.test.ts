import { describe, expect, it } from 'vitest'
import { ofrecidosPorElCambio, paraReforzarDeLaPractica } from './que-cambio'
import type { CambioDeTema } from './autodidacta-progreso'

const nuevo = (tema: string, a: CambioDeTema['a']): CambioDeTema => ({ tema, de: 'sin_datos', a, mejoro: a !== 'flojo' })

describe('L18-c (C397) · «Qué cambió» con todo saliendo de «sin datos»', () => {
  it('devuelve los temas que quedaron a reforzar, en orden', () => {
    expect(paraReforzarDeLaPractica([nuevo('X', 'flojo'), nuevo('Y', 'bien'), nuevo('Z', 'flojo')])).toEqual(['X', 'Z'])
  })
  it('con algún cambio que ya tenía datos, no se resume', () => {
    expect(paraReforzarDeLaPractica([nuevo('X', 'flojo'), { tema: 'Y', de: 'flojo', a: 'regular', mejoro: true }])).toBeNull()
  })
  it('sin ninguno a reforzar, o sin cambios, tampoco', () => {
    expect(paraReforzarDeLaPractica([nuevo('X', 'bien'), nuevo('Y', 'regular')])).toBeNull()
    expect(paraReforzarDeLaPractica([])).toBeNull()
  })
})

describe('L20-b (C407) · los temas que «Qué cambió» ofrece practicar', () => {
  it('son los que quedaron a reforzar y siguen en la materia', () => {
    expect(ofrecidosPorElCambio([nuevo('X', 'flojo'), nuevo('Y', 'flojo'), nuevo('Z', 'bien')], ['Y', 'Z'])).toEqual(['Y'])
    expect(ofrecidosPorElCambio([nuevo('X', 'flojo')])).toEqual(['X'])
  })
  it('ninguno si todavía no se sabe qué cambió o si es la lista de siempre', () => {
    expect(ofrecidosPorElCambio(null, ['X'])).toEqual([])
    expect(ofrecidosPorElCambio([{ tema: 'X', de: 'regular', a: 'flojo', mejoro: false }], ['X'])).toEqual([])
  })
})
