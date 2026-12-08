import { describe, expect, it } from 'vitest'
import { pedagogyProfileToContext } from './teacher-programs'
import type { PedagogyProfile } from './types'

const base = { level: 'Secundario', degree: 'No aplica', academicYear: '3er Año', complexity: 'Intermedia', assessmentStyle: 'mixto' }

describe('pedagogyProfileToContext · metodología opcional (AS4)', () => {
  it('con metodología vacía no hay línea «Metodologia:» ni «undefined»', () => {
    const texto = pedagogyProfileToContext({ ...base, methodology: '' } as PedagogyProfile)
    expect(texto).not.toContain('Metodologia')
    expect(texto).not.toContain('undefined')
    expect(texto).toContain('Complejidad: Intermedia')
  })

  it('con metodología ausente tampoco', () => {
    const texto = pedagogyProfileToContext(base as unknown as PedagogyProfile)
    expect(texto).not.toContain('Metodologia')
    expect(texto).not.toContain('undefined')
  })

  it('con metodología, sí la incluye', () => {
    expect(pedagogyProfileToContext({ ...base, methodology: 'Por problemas.' } as PedagogyProfile)).toContain('Metodologia: Por problemas.')
  })
})
