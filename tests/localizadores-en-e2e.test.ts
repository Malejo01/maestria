/**
 * CT5 · Localizadores de `e2e/` que fallan por cómo buscan y no por la app (`6c259bec`).
 *
 *  - `getByLabel('X')` sin `exact` busca por subcadena: toma dos campos cuando una etiqueta empieza igual que otra
 *    («Nombre del curso», «Tema 6…» frente a «Tema 16…»). El error aparece el día que la pantalla suma el segundo campo.
 *    Todo `getByLabel(` lleva `exact: true` o una RegExp anclada con `^` como primer argumento (una etiqueta que envuelve un
 *    `textarea` o un `select` lleva su texto de opciones: ahí va una RegExp anclada al principio).
 *  - Un `.reload()` pegado a un `.click()`, `.press()`, `.check()` o `waitForURL(` choca con la navegación de la app que
 *    todavía corre después de `load` (`ERR_ABORTED`). Antes tiene que haber una afirmación, una espera o un `goto`.
 *
 * Los specs de `EXCLUIDOS` (IA real) quedan afuera: no se pueden verificar sin IA (C157); se arreglan en la próxima corrida con IA.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXCLUIDOS } from '../scripts/qa/regresion-sin-ia.mjs'

const DIR_E2E = join(__dirname, '..', 'e2e')

/** Llamadas `getByLabel(...)` sin `exact: true` ni RegExp anclada (que empiece con `^`) de primer argumento, con su línea. Lee la llamada entera, aunque ocupe varias líneas. */
export function etiquetasSinExact(texto: string): { linea: number; llamada: string }[] {
  const malas: { linea: number; llamada: string }[] = []
  const re = /getByLabel\(/g
  let m: RegExpExecArray | null
  while ((m = re.exec(texto))) {
    let i = m.index + m[0].length
    const primero = texto.slice(i).match(/^\s*(\S)/)?.[1]
    if (primero === '/') {
      // RegExp: tiene que empezar con ^ (anclada al principio de la etiqueta); sin ancla toma cualquier etiqueta que la contenga.
      if (!/^\s*\/\^/.test(texto.slice(i))) malas.push({ linea: texto.slice(0, m.index).split('\n').length, llamada: texto.slice(m.index, m.index + 60).replace(/\s+/g, ' ') })
      continue
    }
    let profundidad = 1
    while (profundidad && i < texto.length) {
      const c = texto[i]
      if (c === '(') profundidad++
      else if (c === ')') profundidad--
      else if (c === "'" || c === '"' || c === '`') {
        i++
        while (i < texto.length && texto[i] !== c) {
          if (texto[i] === '\\') i++
          i++
        }
      }
      i++
    }
    const llamada = texto.slice(m.index, i)
    if (!/exact:\s*true/.test(llamada)) malas.push({ linea: texto.slice(0, m.index).split('\n').length, llamada: llamada.replace(/\s+/g, ' ') })
  }
  return malas
}

const PEGADA_A_UNA_NAVEGACION = /\.(click|press|check|dblclick)\(|waitForURL\(/

/** Los `.reload(` cuya sentencia anterior (sin contar líneas vacías ni comentarios) es un clic, una tecla, un check o un `waitForURL`. */
export function recargasPegadasANavegacion(texto: string): number[] {
  const lineas = texto.split(/\r?\n/)
  const malas: number[] = []
  lineas.forEach((linea, n) => {
    if (!/\.reload\(/.test(linea)) return
    let k = n - 1
    while (k >= 0 && (lineas[k].trim() === '' || /^\s*(\/\/|\/\*|\*)/.test(lineas[k]))) k--
    if (k >= 0 && PEGADA_A_UNA_NAVEGACION.test(lineas[k])) malas.push(n + 1)
  })
  return malas
}

const SPECS = readdirSync(DIR_E2E)
  .filter((n) => n.endsWith('.ts') && !(n in EXCLUIDOS))
  .sort()
const leer = (n: string) => readFileSync(join(DIR_E2E, n), 'utf8')

describe('CT5 · localizadores de e2e/ (sin los specs con IA real)', () => {
  it('lee e2e/ y deja afuera solo los EXCLUIDOS', () => {
    expect(SPECS.length).toBeGreaterThan(50)
    expect(SPECS.some((n) => n in EXCLUIDOS)).toBe(false)
  })

  it('todo getByLabel lleva exact: true o una RegExp que empieza con ^', () => {
    const malas = SPECS.flatMap((n) => etiquetasSinExact(leer(n)).map((e) => `${n}:${e.linea} ${e.llamada}`))
    expect(malas).toEqual([])
  })

  it('ningún reload() va pegado a un clic, una tecla, un check o un waitForURL', () => {
    const malas = SPECS.flatMap((n) => recargasPegadasANavegacion(leer(n)).map((l) => `${n}:${l}`))
    expect(malas).toEqual([])
  })

  describe('la guardia muerde (mutaciones)', () => {
    it('cq3 como estaba: clic y recarga sin nada en el medio', () => {
      const asi = `      await p.getByRole('button', { name: X }).click()\n      await p.reload()\n`
      expect(recargasPegadasANavegacion(asi)).toEqual([2])
      const conEspera = `      await p.getByRole('button', { name: X }).click()\n      // señal\n\n      await expect(tarjeta).toBeVisible()\n      await p.reload()\n`
      expect(recargasPegadasANavegacion(conEspera)).toEqual([])
      expect(recargasPegadasANavegacion(`await page.waitForURL(/pase=1/)\n// x\nawait page.reload()\n`)).toEqual([3])
    })

    it("un getByLabel('Tu nombre') suelto se pone en rojo", () => {
      expect(etiquetasSinExact(`await page.getByLabel('Tu nombre').fill('Ana')`)).toHaveLength(1)
      expect(etiquetasSinExact(`await page.getByLabel(\n  'Tu nombre',\n  { exact: true },\n).fill('Ana')`)).toEqual([])
      expect(etiquetasSinExact(`await page.getByLabel(/^Enunciado(\\s|$)/).fill('x')`)).toEqual([])
      expect(etiquetasSinExact(`await page.getByLabel(/Enunciado/).fill('x')`)).toHaveLength(1)
      expect(etiquetasSinExact(`await page.getByLabel(\n  /^Tema 6/,\n).fill('x')`)).toEqual([])
      expect(etiquetasSinExact(`await d.getByLabel(\n  T.nombre(1)\n).fill('x')`)).toHaveLength(1)
    })
  })
})
