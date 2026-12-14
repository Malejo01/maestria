import { describe, expect, it } from 'vitest'
import { etagDe } from './etag-del-cuerpo'

describe('etagDe', () => {
  it('es entre comillas, estable y cambia con el cuerpo', () => {
    expect(etagDe('{"a":1}')).toMatch(/^"[A-Za-z0-9_-]+"$/)
    expect(etagDe('x')).toBe(etagDe('x'))
    expect(etagDe('x')).not.toBe(etagDe('y'))
  })
})
