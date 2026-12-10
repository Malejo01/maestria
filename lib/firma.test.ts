import { describe, expect, it } from 'vitest'
import { firmar, verificar } from './firma'

describe('firma', () => {
  it('verifica lo que firmó y rechaza cambios', async () => {
    const f = await firmar('hola')
    expect(await verificar('hola', f)).toBe(true)
    expect(await verificar('hola!', f)).toBe(false)
    expect(await verificar('hola', f.slice(0, -1) + (f.endsWith('A') ? 'B' : 'A'))).toBe(false)
    expect(await verificar('hola', undefined)).toBe(false)
  })
})
