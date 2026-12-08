import { describe, expect, it } from 'vitest'
import { sinEmojis } from './sin-emojis'

describe('sinEmojis', () => {
  it('saca un emoji suelto y deja el texto limpio', () => {
    expect(sinEmojis('Pensalo así 💡 con calma')).toBe('Pensalo así con calma')
    expect(sinEmojis('¡Muy bien! 🎉')).toBe('¡Muy bien!')
  })
  it('saca selectores de variación, secuencias con ZWJ, tonos de piel y banderas', () => {
    expect(sinEmojis('Hola ❤️')).toBe('Hola')
    expect(sinEmojis('Hola 👩‍🏫 seño')).toBe('Hola seño')
    expect(sinEmojis('Hola 👍🏽')).toBe('Hola')
    expect(sinEmojis('Argentina 🇦🇷')).toBe('Argentina')
    expect(sinEmojis('Paso 1️⃣ listo')).toBe('Paso 1 listo')
  })
  it('no toca letras con tilde, números ni signos de matemática', () => {
    const texto = 'Años: ñandú, x² + 3 → 5 ≈ π; ¿cuánto es 10 %?'
    expect(sinEmojis(texto)).toBe(texto)
  })
  it('un texto vacío o que no es texto queda vacío', () => {
    expect(sinEmojis('')).toBe('')
    expect(sinEmojis(undefined as unknown as string)).toBe('')
  })
})
