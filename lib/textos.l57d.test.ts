import { describe, expect, it } from 'vitest'
import { PROGRAMAS_ADMIN } from './textos'

describe('L57 (C683) · subir programas', () => {
  it('avisa que cada archivo se lee con IA y tiene costo', () => {
    expect(PROGRAMAS_ADMIN.subir.detalle).toContain('Cada archivo se lee con IA (tiene costo) y queda como borrador.')
  })
})
