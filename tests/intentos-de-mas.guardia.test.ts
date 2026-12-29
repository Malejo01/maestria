import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * EQE6.1 · Todo lugar del servidor que decide con `assignmentState` qué puede hacer UN alumno tiene que contar los intentos (y la
 * fecha) que le sumó su docente. Si falta en uno, el alumno ve la tarea y no la puede entregar.
 */
const archivos = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === 'node_modules' || e.name.startsWith('.') ? [] : archivos(join(dir, e.name))) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  )

/** Definen o reciben la ventana ya resuelta (puros o del cliente): no leen la base. */
const lee = (texto: string) => /max_attempts/.test(texto) && /from '@\/lib\/db'/.test(texto)

describe('EQE6.1 · los intentos de más se cuentan en todos lados', () => {
  it('quien lee la tarea de la base y decide si el alumno puede rendir usa conIntentosDeMas', () => {
    const deciden = ['app', 'lib'].flatMap(archivos).filter((ruta) => {
      const texto = readFileSync(ruta, 'utf8')
      return lee(texto) && /\b(assignmentState|cuestionariosRindibles)\(/.test(texto)
    })
    expect(deciden.length).toBeGreaterThanOrEqual(5)
    expect(deciden.filter((ruta) => !/conIntentosDeMas\(/.test(readFileSync(ruta, 'utf8')))).toEqual([])
  })
})
