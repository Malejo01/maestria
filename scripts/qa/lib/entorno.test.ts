import { describe, expect, it } from 'vitest'
import { leerClaves } from './entorno'

describe('leerClaves', () => {
  it('sólo toma las claves de IA, sin comillas, y deja afuera DATABASE_URL', () => {
    const texto = ['# comentario', 'DATABASE_URL="postgresql://x"', 'AI_GATEWAY_API_KEY="abc"', "ANTHROPIC_API_KEY='def'", '', 'GOOGLE_GENERATIVE_AI_API_KEY=ghi  ', 'OTRA=1'].join('\r\n')
    expect(leerClaves(texto)).toEqual({ AI_GATEWAY_API_KEY: 'abc', ANTHROPIC_API_KEY: 'def', GOOGLE_GENERATIVE_AI_API_KEY: 'ghi' })
  })

  it('una clave vacía no cuenta', () => {
    expect(leerClaves('ANTHROPIC_API_KEY=\nAI_GATEWAY_API_KEY=""')).toEqual({})
  })
})
