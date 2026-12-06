import { describe, expect, it } from 'vitest'
import { textoDeErrorDeIngreso } from './ingreso-error'
import { INGRESO } from './textos'

describe('textoDeErrorDeIngreso', () => {
  it('sin error no dice nada', () => {
    expect(textoDeErrorDeIngreso(null)).toBeUndefined()
    expect(textoDeErrorDeIngreso('')).toBeUndefined()
  })
  it('traduce los códigos de Auth.js', () => {
    expect(textoDeErrorDeIngreso('OAuthAccountNotLinked')).toBe(INGRESO.errores.cuentaDistinta)
    expect(textoDeErrorDeIngreso('AccessDenied')).toBe(INGRESO.errores.sinPermiso)
    expect(textoDeErrorDeIngreso('Configuration')).toBe(INGRESO.errores.configuracion)
  })
  it('un código desconocido cae en el texto general, nunca en el código crudo', () => {
    expect(textoDeErrorDeIngreso('Rarisimo')).toBe(INGRESO.errores.generico)
  })
})
