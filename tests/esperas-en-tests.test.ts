/**
 * CJ6 · Una prueba no mira «antes de tiempo». Después de `await waitFor(() => expect(<x>).toHaveBeenCalled…)`, la línea
 * siguiente no puede ser un `expect(screen.queryBy…)`, un `expect(container.innerHTML|textContent)` ni un
 * `expect(screen.getByRole('status'|'alert')…)` sin `await`: lo que se espera es la llamada, no que la pantalla ya la haya
 * recibido, y una negativa así pasa siempre sin probar nada. Lo correcto: `await vaciarPromesas()` antes de la negativa, o
 * `waitFor` / `findBy` en la positiva.
 *
 * CL5 · Lo mismo para el foco. Después de un `await` que espera OTRA cosa (`findBy…` o un `waitFor` que no habla del foco), la
 * primera afirmación sobre `document.activeElement` / `toHaveFocus` no puede ir suelta: el foco lo pone otro efecto, un instante
 * después, y con la máquina cargada falla; si es negativa, pasa siempre sin probar nada. Lo correcto: la positiva dentro de
 * `waitFor`; la negativa después de `await vaciarPromesas()`. Las que siguen a un `waitFor` del mismo foco quedan como están.
 *
 * Guardia angosta a propósito: no intenta adivinar nada más.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const SALTAR = new Set(['node_modules', '.next', '.git', '.claude', 'design-reference', 'qa-fixtures'])

function pruebas(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (SALTAR.has(nombre)) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) pruebas(ruta, salida)
    else if (/\.test\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

let cache: { rel: string; texto: string }[] | null = null
/** Lee los tests una sola vez para las dos guardias (el recorrido del repo es lo que más tarda). */
function textos(): { rel: string; texto: string }[] {
  cache ??= pruebas(RAIZ)
    .map((ruta) => ({ rel: relative(RAIZ, ruta).split(sep).join('/'), texto: readFileSync(ruta, 'utf8') }))
    .filter((t) => t.rel !== 'tests/esperas-en-tests.test.ts')
  return cache
}

const ESPERA = /await\s+waitFor\(\s*\(\)\s*=>\s*expect\([^\n]*\)\s*\.(?:not\.)?toHaveBeenCalled/
const MIRA_ANTES =
  /^\s*expect\(\s*(?:screen\.queryBy|container\.(?:innerHTML|textContent)|screen\.getByRole\(\s*['"](?:status|alert)['"])/

/** Excepciones: «archivo:línea» → motivo. Solo con motivo. */
const EXCEPCIONES: Record<string, string> = {}

export function hallazgos(texto: string): number[] {
  const lineas = texto.split('\n')
  const salida: number[] = []
  for (let i = 0; i < lineas.length - 1; i++) {
    if (!ESPERA.test(lineas[i])) continue
    let j = i + 1
    while (j < lineas.length && lineas[j].trim() === '') j++
    if (j < lineas.length && MIRA_ANTES.test(lineas[j])) salida.push(j + 1)
  }
  return salida
}

const AFIRMA_FOCO = /^\s*expect\([^\n]*(?:document\.activeElement|toHaveFocus)/

function balance(linea: string): number {
  // cierres menos aperturas, sin mirar strings: alcanza para el estilo del repo.
  let b = 0
  for (const c of linea) {
    if ('([{'.includes(c)) b--
    else if (')]}'.includes(c)) b++
  }
  return b
}

/** Líneas (1-based) donde se afirma el foco justo después de esperar otra cosa. */
export function hallazgosDeFoco(texto: string): number[] {
  if (!/document\.activeElement|toHaveFocus/.test(texto)) return []
  const lineas = texto.split('\n')
  const salida: number[] = []
  for (let i = 1; i < lineas.length; i++) {
    if (!AFIRMA_FOCO.test(lineas[i])) continue
    // Retrocede por las sentencias anteriores: salta comentarios y `expect(...)` que no son del foco, hasta dar con la espera.
    let p = i - 1
    let espera = false
    while (p >= 0) {
      while (p >= 0 && (lineas[p].trim() === '' || /^\s*\/\//.test(lineas[p]))) p--
      if (p < 0 || balance(lineas[p]) < 0) break // la línea anterior abre un bloque (afirmación dentro de un waitFor)
      let ini = p
      let acumulado = balance(lineas[p])
      while (acumulado > 0 && ini > 0) {
        ini--
        acumulado += balance(lineas[ini])
      }
      const sentencia = lineas.slice(ini, p + 1).join('\n')
      if (/activeElement|toHaveFocus/.test(sentencia)) break
      if (/\bawait\s+(?:[\s\S]*?\b(?:findBy|findAllBy)|waitFor\()/.test(sentencia)) {
        espera = true
        break
      }
      // DE5 · una declaración sin `await` (`const h1 = container.querySelector('h1')`) no espera nada: se la salta, como a un `expect` ajeno.
      const sinAwait = /^\s*(?:const|let)\s/.test(sentencia) && !/\bawait\b/.test(sentencia)
      if (!sinAwait && !/^\s*expect\(/.test(sentencia)) break
      p = ini - 1
    }
    if (!espera) continue
    salida.push(i + 1)
  }
  return salida
}

// EQB5.1b · Recorren el repo entero: con la máquina cargada el global de 15 s no alcanza.
const TIEMPO = 120_000

describe('CJ6 · las pruebas no miran antes de tiempo', () => {
  it('la guardia reconoce lo prohibido y deja pasar lo bueno', () => {
    const mal = "await waitFor(() => expect(f).toHaveBeenCalled())\nexpect(screen.queryByText('x')).toBeNull()"
    const bien = "await waitFor(() => expect(f).toHaveBeenCalled())\nawait vaciarPromesas()\nexpect(screen.queryByText('x')).toBeNull()"
    const estado = "await waitFor(() => expect(f).toHaveBeenCalled())\nexpect(screen.getByRole('status').textContent).toBe('x')"
    expect(hallazgos(mal)).toEqual([2])
    expect(hallazgos(estado)).toEqual([2])
    expect(hallazgos(bien)).toEqual([])
  })

  it('CL5 · la guardia del foco reconoce lo prohibido y deja pasar lo bueno', () => {
    const mal = "await screen.findByRole('alert')\nexpect(document.activeElement).toBe(el)"
    const malEnBloque = "await waitFor(() => {\n  expect(f).toHaveBeenCalled()\n})\nexpect(el).not.toHaveFocus()"
    const bien = "await waitFor(() => {\n  expect(document.activeElement).toBe(el)\n})\nexpect(document.activeElement).toBe(el)"
    const conPausa = "await screen.findByRole('alert')\nawait vaciarPromesas()\nexpect(el).not.toHaveFocus()"
    expect(hallazgosDeFoco(mal)).toEqual([2])
    expect(hallazgosDeFoco(malEnBloque)).toEqual([4])
    expect(hallazgosDeFoco(bien)).toEqual([])
    expect(hallazgosDeFoco(conPausa)).toEqual([])
  })

  it('DE5 · la guardia del foco no se deja tapar por un `const` entre la espera y la afirmación', () => {
    // El caso de CW7: espera, `const`, `expect` ajeno, foco.
    const cw7 = "await waitFor(() => expect(container.querySelector('h1')).toBeTruthy())\nconst h1 = container.querySelector('h1') as HTMLElement\nexpect(h1.textContent).toBe('x')\nexpect(document.activeElement).toBe(h1)"
    const conLet = "await screen.findByRole('alert')\nlet el = null\nexpect(document.activeElement).toBe(el)"
    // Un `const` después de un `waitFor` del mismo foco no es un hallazgo.
    const bien = "await waitFor(() => expect(document.activeElement).toBe(el))\nconst otro = el.parentElement\nexpect(document.activeElement).toBe(otro)"
    // Un `const x = await …` sigue siendo la espera.
    const conAwait = "const el = await screen.findByRole('alert')\nexpect(document.activeElement).toBe(el)"
    expect(hallazgosDeFoco(cw7)).toEqual([4])
    expect(hallazgosDeFoco(conLet)).toEqual([3])
    expect(hallazgosDeFoco(bien)).toEqual([])
    expect(hallazgosDeFoco(conAwait)).toEqual([2])
  })

  it('ninguna prueba afirma el foco justo después de esperar otra cosa', () => {
    const malas: string[] = []
    for (const { rel, texto } of textos()) {
      for (const linea of hallazgosDeFoco(texto)) {
        if (!EXCEPCIONES[`${rel}:${linea}`]) malas.push(`${rel}:${linea}`)
      }
    }
    expect(malas).toEqual([])
  }, TIEMPO)

  it('ninguna prueba afirma una pantalla justo después de esperar a un mock', () => {
    const malas: string[] = []
    for (const { rel, texto } of textos()) {
      for (const linea of hallazgos(texto)) {
        if (!EXCEPCIONES[`${rel}:${linea}`]) malas.push(`${rel}:${linea}`)
      }
    }
    expect(malas).toEqual([])
  }, TIEMPO)
})
