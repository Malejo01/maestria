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
  it('deja las flechas y los signos de matemática que Extended_Pictographic agarraría', () => {
    expect(sinEmojis('Confunde A ↔ B')).toBe('Confunde A ↔ B')
    expect(sinEmojis('3 ➗ 4 y 2 ➕ 2 ➖ 1 ✖ 3')).toBe('3 ➗ 4 y 2 ➕ 2 ➖ 1 ✖ 3')
    expect(sinEmojis('Pasa de x ↗ y, ✔ correcto, © ™')).toBe('Pasa de x ↗ y, ✔ correcto, © ™')
    expect(sinEmojis('Suma 3 ➕ 4 💡')).toBe('Suma 3 ➕ 4')
  })
  it('un texto vacío o que no es texto queda vacío', () => {
    expect(sinEmojis('')).toBe('')
    expect(sinEmojis(undefined as unknown as string)).toBe('')
  })
})
