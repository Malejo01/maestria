/**
 * CT4 · Los e2e no usan esperas que Playwright ignora. La pareja de `tests/esperas-en-tests.test.ts` para `e2e/`.
 *
 * 1. `isVisible`, `isHidden`, `isEnabled`, `isChecked` o `isEditable` con un objeto que lleve `timeout`: en Playwright 1.63 la
 *    opción se ignora y la función contesta ya, así que la rama opcional se saltea sin aviso si el control llega tarde.
 *    Lo correcto: `expect(opcional.or(siguiente)).toBeVisible({ timeout })` y después `isVisible()`, o `aparece(locator, ms)`
 *    de `e2e/ayudas.ts` (armado sobre `waitFor`).
 * 2. Un `test.skip(` cuya condición sale de un `isVisible()` necesita antes, en la misma función, un
 *    `expect(…).toBeVisible` o un `waitFor`: el salteo depende de una válvula del servidor, no del reloj.
 *
 * Los specs de `EXCLUIDOS` (recorridos con IA real) quedan fuera (C157): no se pueden verificar sin IA.
 * Guardia angosta a propósito, como la de CJ6.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXCLUIDOS } from '../scripts/qa/regresion-sin-ia.mjs'

const E2E = join(__dirname, '..', 'e2e')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) archivos(ruta, salida)
    else if (e.name.endsWith('.ts')) salida.push(ruta)
  }
  return salida
}

const propios = archivos(E2E)
  .map((ruta) => ({ rel: ruta.slice(E2E.length + 1).split('\\').join('/'), texto: readFileSync(ruta, 'utf8') }))
  .filter((a) => !Object.hasOwn(EXCLUIDOS, a.rel))

const SIN_COMENTARIO = (linea: string) => (/^\s*(\/\/|\*|\/\*)/.test(linea) ? '' : linea)
const CON_TIMEOUT = /\.(?:isVisible|isHidden|isEnabled|isChecked|isEditable)\(\s*\{[^)]*\btimeout\b/
const SKIP_CON_ESTADO = /test\.skip\([^\n]*\.(?:isVisible|isHidden|isEnabled|isChecked|isEditable)\(/
const ESPERA_POSITIVA = /toBeVisible\(|\.waitFor\(|aparece\(/
const INICIO_DE_FUNCION = /^(?:export\s+)?(?:async\s+)?function\b|^(?:export\s+)?const\s+\w+\s*=\s*async\b|^\s*(?:test|setup)(?:\.\w+)*\(\s*['"`]/

export function conTimeoutIgnorado(texto: string): number[] {
  return texto.split('\n').flatMap((l, i) => (CON_TIMEOUT.test(SIN_COMENTARIO(l)) ? [i + 1] : []))
}

export function saltosSinPositiva(texto: string): number[] {
  const lineas = texto.split('\n')
  const salida: number[] = []
  let inicio = 0
  lineas.forEach((l, i) => {
    if (INICIO_DE_FUNCION.test(l)) inicio = i
    if (!SKIP_CON_ESTADO.test(SIN_COMENTARIO(l))) return
    const antes = lineas.slice(inicio, i).map(SIN_COMENTARIO).join('\n')
    if (!ESPERA_POSITIVA.test(antes)) salida.push(i + 1)
  })
  return salida
}

describe('esperas de los e2e', () => {
  it('ninguna comprobación de estado lleva un timeout que Playwright ignora', () => {
    const malas = propios.flatMap((a) => conTimeoutIgnorado(a.texto).map((n) => `${a.rel}:${n}`))
    expect(malas, 'usá aparece(locator, ms) o expect(a.or(b)).toBeVisible({ timeout })').toEqual([])
  })

  it('un test.skip por un isVisible() tiene antes una espera positiva', () => {
    const malas = propios.flatMap((a) => saltosSinPositiva(a.texto).map((n) => `${a.rel}:${n}`))
    expect(malas, 'antes de saltear, expect(…).toBeVisible() de algo que siempre está').toEqual([])
  })

  it('la guardia ve lo que tiene que ver', () => {
    expect(conTimeoutIgnorado("if (await x.isVisible({ timeout: 1 }).catch(() => false)) y")).toEqual([1])
    expect(conTimeoutIgnorado('if (await x.isVisible()) y\n// x.isVisible({ timeout: 1 })')).toEqual([])
    expect(saltosSinPositiva("async function a() {\n  test.skip(!(await b.isVisible()), 'm')\n}")).toEqual([2])
    expect(saltosSinPositiva("async function a() {\n  await expect(g).toBeVisible()\n  test.skip(!(await b.isVisible()), 'm')\n}")).toEqual([])
  })

  it('mira los specs que tocó CT4 (la lista no queda vacía)', () => {
    expect(propios.some((a) => a.rel === 'ayudas.ts')).toBe(true)
    expect(propios.some((a) => a.rel === 'ah1-ingreso-email.spec.ts')).toBe(true)
  })
})
