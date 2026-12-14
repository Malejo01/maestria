import { describe, expect, it } from 'vitest'
import { EMAIL_PROVIDER_ID, LARGO_DEL_CODIGO, normalizarCodigo, normalizarEmail } from './ingreso-email-formato'

describe('ingreso-email-formato', () => {
  it('las constantes que el navegador y el servidor comparten', () => {
    expect(EMAIL_PROVIDER_ID).toBe('email-codigo')
    expect(LARGO_DEL_CODIGO).toBe(6)
  })

  it('normalizarEmail: recorta y pasa a minúscula', () => {
    expect(normalizarEmail('  Ana@Ejemplo.COM ')).toBe('ana@ejemplo.com')
  })

  it('normalizarEmail: lo que no es un email (o no es texto) da null', () => {
    for (const v of ['', 'sin-arroba', 'a@', 12, null, undefined, {}]) expect(normalizarEmail(v)).toBeNull()
    expect(normalizarEmail(`${'a'.repeat(250)}@ej.com`)).toBeNull()
  })

  it('normalizarCodigo: acepta "123 456" y "123-456"', () => {
    expect(normalizarCodigo('123456')).toBe('123456')
    expect(normalizarCodigo('123 456')).toBe('123456')
    expect(normalizarCodigo(' 123-456 ')).toBe('123456')
  })

  it('normalizarCodigo: otra cantidad de dígitos, letras o algo que no es texto dan null', () => {
    for (const v of ['12345', '1234567', '12345a', '', 123456, null]) expect(normalizarCodigo(v)).toBeNull()
  })
})
