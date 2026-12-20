/**
 * BZ3 · GUARDIÁN de la vista de la docente (docs/decisiones/bz0-institucional-2.md §8). El SQL de `leerVistaDelCurso` nunca lee las
 * respuestas del alumno, sus notas, la fecha del examen ni «cómo te fue»; ni la fecha exacta de la última práctica (el tramo se
 * calcula en el SQL y solo sale el tramo). Lee el código fuente de la función, no un mock.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const FUENTE = readFileSync(path.resolve(__dirname, '../lib/cursos-institucion-server.ts'), 'utf8').replace(/\r\n/g, '\n')

function funcion(nombre: string): string {
  const desde = FUENTE.indexOf(`export async function ${nombre}(`)
  expect(desde, `no encuentro ${nombre}`).toBeGreaterThan(-1)
  const hasta = FUENTE.indexOf('\n}\n', desde)
  return FUENTE.slice(desde, hasta + 3)
}

const PROHIBIDO = [/quiz_answers/i, /quiz_attempts/i, /\bscore\b/i, /\bnota\b/i, /\bnotas\b/i, /como_?te_?fue/i, /fecha_examen/i, /selected_answer/i, /answer_payload/i, /\bultimo_?uso\b/i, /comentario/i, /feedback/i]

describe('BZ3 · el SQL de leerVistaDelCurso', () => {
  const sqlDeLaVista = funcion('leerVistaDelCurso')

  it.each(PROHIBIDO)('nunca nombra %s', (patron) => {
    expect(sqlDeLaVista).not.toMatch(patron)
  })

  it('solo lee de estas tablas', () => {
    const tablas = [...sqlDeLaVista.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)/gi)].map((m) => m[1].toLowerCase())
    expect([...new Set(tablas)].sort()).toEqual(['autodidacta_resultados', 'cursos_institucion', 'miembros_institucion', 'programas_compartidos', 'teacher_programs', 'users'])
  })

  it('de autodidacta_resultados solo toca tipo, por_tema y creado_el (más las llaves)', () => {
    const columnas = new Set([...sqlDeLaVista.matchAll(/\br\.([a-z_]+)/g)].map((m) => m[1]))
    expect([...columnas].sort()).toEqual(['creado_el', 'id', 'por_tema', 'program_id', 'tipo'])
  })

  it('la fecha de la última práctica no sale: solo se la compara con NOW() adentro del SQL', () => {
    expect(sqlDeLaVista).not.toMatch(/MAX\(r\.creado_el\)\s+AS\s/i)
    expect(sqlDeLaVista).toMatch(/AS tramo/)
  })

  it('el consentimiento está en el WHERE, no se filtra después', () => {
    expect(sqlDeLaVista).toMatch(/WHERE[\s\S]*t\.compartir_con_profe = TRUE[\s\S]*GROUP BY/)
  })

  it('el guardián de verdad detecta lo que prohíbe', () => {
    expect('SELECT score FROM quiz_answers').toMatch(PROHIBIDO[0])
    expect('SELECT t.fecha_examen').toMatch(PROHIBIDO[6])
  })
})
