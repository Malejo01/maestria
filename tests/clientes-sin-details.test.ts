import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * LS276a · Ninguna pantalla lee el `details` de una respuesta de la API: es el mensaje crudo de la excepción del servidor
 * (nombres de tablas, hosts, consultas). La persona lee `error`. Mira `app/` (menos `app/api`), `components/`, `hooks/` y `lib/`.
 * Lo que no cuenta: la etiqueta HTML `<details>`, las propiedades `details` de tipos del servidor (rutas y `lib/*-server.ts`).
 */
const RAIZ = join(__dirname, '..')
/** Archivos del servidor que arman el cuerpo de la respuesta (no son pantallas). Solo se achica. */
const DEL_SERVIDOR = new Set(['lib/vista-del-grupo-server.ts'])

function fuentes(dir: string): string[] {
  const salida: string[] = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.next' || rel === 'app/api') continue
      salida.push(...fuentes(ruta))
    } else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name)) salida.push(rel)
  }
  return salida
}

/** `x.details`, `x?.details`, `{ details }` o `details:` en código, sin contar la etiqueta `<details>` ni comentarios de línea. */
const LEE_DETAILS = /(?:\?\.|\.)details\b|\{\s*details\b|\bdetails\s*[:,}]/

/** La línea sin etiquetas `<details>` ni textos entre comillas (un mensaje que dice «details» no es leer el campo). */
const sinTextos = (linea: string) => linea.replace(/<\/?details\b[^>]*>/g, '').replace(/(['"`])(?:\\.|(?!\1).)*\1/g, "''")

describe('ningún cliente lee `details` de la API', () => {
  const todos = ['app', 'components', 'hooks', 'lib'].flatMap((d) => fuentes(join(RAIZ, d))).filter((f) => !DEL_SERVIDOR.has(f))

  it('hay archivos que mirar (si no, la guardia está ciega)', () => {
    expect(todos.length).toBeGreaterThan(300)
  })

  it('ninguno lo lee', () => {
    const malos = todos.filter((f) =>
      leerFuente(f)
        .split('\n')
        .some((linea) => !/^\s*(\/\/|\*|\/\*)/.test(linea) && LEE_DETAILS.test(sinTextos(linea))),
    )
    expect(malos).toEqual([])
  })

  it('reconoce los modos en que se leía', () => {
    for (const linea of ['const m = data?.details', 'cuerpo.details', 'const { details } = body', "return { error, details: 'x' }"]) {
      expect(LEE_DETAILS.test(linea), linea).toBe(true)
    }
    expect(LEE_DETAILS.test('<details data-x="1">'.replace(/<\/?details\b[^>]*>/g, ''))).toBe(false)
  })
})
