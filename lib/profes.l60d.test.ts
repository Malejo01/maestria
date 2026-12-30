import { describe, expect, it } from 'vitest'
import { linkParaEmpezar } from './profes'

/** L60-5 · El botón conserva las UTM por si la cookie de origen no se escribió. */
const de = (query: string) => new URL(linkParaEmpezar(new URLSearchParams(query)), 'https://x.test').searchParams

describe('linkParaEmpezar · UTM', () => {
  it('copia las cuatro', () => {
    const p = de('utm_source=meta&utm_medium=paid&utm_campaign=ad-enero&utm_content=a2-revisas&utm_term=x&otra=y')
    expect([p.get('utm_source'), p.get('utm_medium'), p.get('utm_campaign'), p.get('utm_content')]).toEqual(['meta', 'paid', 'ad-enero', 'a2-revisas'])
    expect(p.get('utm_term')).toBeNull()
    expect(p.get('otra')).toBeNull()
    expect(p.get('rol')).toBe('docente')
  })
  it('las que no vienen o no sirven no se agregan', () => {
    const p = de('utm_source=%3Cscript%3E&utm_medium=')
    expect([...p.keys()].filter((k) => k.startsWith('utm_'))).toEqual([])
  })
})
