/**
 * AG8 · La pantalla del alumno (aulas) cumple lo que el encargo pide del
 * invitado. Análisis estático: la página es un componente cliente grande y su
 * render completo depende de media app; lo que importa acá son tres guardas.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const fuente = readFileSync(join(__dirname, '..', 'app/(app)/aulas/page.tsx'), 'utf8')

describe('AG8 · aulas para el invitado', () => {
  it('lee cuántas le quedan de /api/student/guest/practica', () => {
    expect(fuente).toContain("'/api/student/guest/practica'")
  })

  it('muestra el tope sólo al invitado, con textoDeTope(quedan)', () => {
    expect(fuente).toMatch(/esInvitado && practicaInvitado && puedePracticar\(classroom\)[\s\S]{0,300}textoDeTope\(practicaInvitado\.quedan\)/)
  })

  it('con 0 prácticas no monta el generador de preguntas', () => {
    expect(fuente).toMatch(/!\(esInvitado && practicaInvitado\?\.quedan === 0\)[\s\S]{0,120}<SubjectContent/)
  })

  it('en un grupo con la práctica apagada dice por qué (texto de textos.ts)', () => {
    expect(fuente).toMatch(/practicaInvitado\?\.apagados\.includes\(classroom\.id\)[\s\S]{0,200}PRACTICA_SIN_CUENTA\.invitado\.apagada/)
  })
})
