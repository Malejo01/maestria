import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MIN_ANSWERS_FOR_TOPIC_SIGNAL } from '@/lib/origen-del-tema'
import { NOTA_PARCIAL_EN_DETALLE } from '@/lib/textos'

/** EQB40.1b · El mínimo que se lee bajo la planilla es el que usa el informe. */
describe('mínimo de un tema flojo', () => {
  it('el texto sale de la constante', () => {
    expect(NOTA_PARCIAL_EN_DETALLE.minimoDeTemaFlojo(MIN_ANSWERS_FOR_TOPIC_SIGNAL)).toBe(`Un tema aparece como flojo con ${MIN_ANSWERS_FOR_TOPIC_SIGNAL} respuestas o más.`)
  })
  it('la ruta del informe no define la suya', () => {
    const ruta = readFileSync('app/api/teacher/classrooms/[id]/report/route.ts', 'utf8')
    expect(ruta).not.toMatch(/const MIN_ANSWERS_FOR_TOPIC_SIGNAL/)
    expect(ruta).toMatch(/MIN_ANSWERS_FOR_TOPIC_SIGNAL[^\n]*from '@\/lib\/origen-del-tema'/)
  })
})
