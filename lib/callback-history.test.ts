import { describe, expect, it } from 'vitest'
import { callbackDeHistory } from './callback-history'

describe('BE2 · callbackDeHistory', () => {
  it('sin query vuelve a /history', () => expect(callbackDeHistory({})).toBe('/history'))
  it('conserva la query', () => {
    expect(callbackDeHistory({ tab: 'reforzar' })).toBe('/history?tab=reforzar')
    expect(callbackDeHistory({ tab: 'temas', intento: '12' })).toBe('/history?tab=temas&intento=12')
  })
  it('codifica lo raro y nunca sale de /history', () => {
    const r = callbackDeHistory({ tab: '//evil.com?x=1&y=2', otro: ['a', 'b'] })
    expect(r.startsWith('/history?')).toBe(true)
    expect(r).not.toContain('//evil')
    expect(r).toContain('otro=a&otro=b')
  })
})
