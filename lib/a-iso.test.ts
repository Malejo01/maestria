import { describe, expect, it } from 'vitest'
import { aIso } from './a-iso'

describe('aIso (LS335)', () => {
  it('pasa texto y Date a ISO', () => {
    expect(aIso('2026-12-08T02:30:00Z')).toBe('2026-12-08T02:30:00.000Z')
    expect(aIso(new Date('2026-12-08T02:30:00Z'))).toBe('2026-12-08T02:30:00.000Z')
  })
  it('sin valor devuelve null', () => {
    expect(aIso(null)).toBeNull()
    expect(aIso(undefined)).toBeNull()
    expect(aIso('')).toBeNull()
  })
})
