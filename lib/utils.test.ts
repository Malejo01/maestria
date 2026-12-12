import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('junta clases y descarta lo falso', () => {
    expect(cn('a', false && 'b', undefined, null, 'c')).toBe('a c')
    expect(cn({ x: true, y: false }, ['z'])).toBe('x z')
  })

  it('la última clase de Tailwind que choca gana', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4')
    expect(cn('text-sm px-2', 'px-6')).toBe('text-sm px-6')
  })
})
