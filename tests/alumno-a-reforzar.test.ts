import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CHIP_TEMA, MI_PROGRESO, MIS_TAREAS_ALUMNO, PROGRESO_POR_TEMA, RESULTADO_DEL_DIAGNOSTICO } from '@/lib/textos'

/**
 * EQD1.1 (decisión F3) · El alumno lee «A reforzar», no «Flojo»; la docente sigue leyendo «Flojo». «Me preparo solo» y el
 * informe a la familia quedan afuera de esta regla.
 */
function textosDe(valor: unknown): string[] {
  if (typeof valor === 'string') return [valor]
  if (typeof valor === 'function') {
    try {
      return textosDe((valor as (...a: unknown[]) => unknown)(2, 2, 2))
    } catch {
      return []
    }
  }
  return valor && typeof valor === 'object' ? Object.values(valor).flatMap(textosDe) : []
}

describe('lo que lee el alumno no dice «Flojo»', () => {
  it.each(Object.entries({ PROGRESO_POR_TEMA, RESULTADO_DEL_DIAGNOSTICO, MI_PROGRESO, MIS_TAREAS_ALUMNO }))('%s', (_nombre, textos) => {
    const todos = textosDe(textos)
    expect(todos.length).toBeGreaterThan(3)
    expect(todos.filter((t) => /floj/i.test(t))).toEqual([])
  })
  it('la ayuda de Mi progreso tampoco', () => {
    expect(readFileSync(join(__dirname, '..', 'content/ayuda/practicar-y-mi-progreso.md'), 'utf8')).not.toMatch(/floj/i)
  })
  it('la docente sigue leyendo «Flojo»', () => {
    expect(CHIP_TEMA.flojo).toBe('Flojo')
  })
})
