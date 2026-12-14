import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('LS161 · el pie fijo del asistente de «Crear materia» se separa con un borde del sistema', () => {
  const fuente = readFileSync('components/teacher-subject-wizard.tsx', 'utf8')
  const linea = fuente.split('\n').find((l) => l.includes('sticky -bottom-6')) ?? ''

  it('lleva borde superior con token y ninguna sombra', () => {
    expect(linea).toContain('border-t border-borde-fuerte')
    expect(linea).not.toMatch(/shadow/)
  })
})
