import { describe, expect, it, vi } from 'vitest'

/** AK · El repaso nunca trae las preguntas de un diagnóstico (llevarían el acierto y la respuesta correcta). */
const m = vi.hoisted(() => ({ textos: [] as string[] }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    m.textos.push(strings.join('?'))
    return Promise.resolve([])
  },
}))

import { paraRepasarHoy } from './repaso-server'

describe('repaso-server', () => {
  it('la consulta deja afuera los diagnósticos', async () => {
    await paraRepasarHoy('alumno-1')
    expect(m.textos[0]).toContain("<> 'diagnostico'")
  })
})
