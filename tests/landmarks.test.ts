/**
 * LS411 · Puntos de referencia (landmarks), con el compilador de TypeScript sobre el JSX real:
 *  1. cada pantalla (page.tsx) tiene exactamente un `<main>`: se cuentan los del layout raíz, los de los layouts de arriba y los de la
 *     página, y los de los componentes que ellos importan (recursivo);
 *  2. los `<nav>` de una misma pantalla se distinguen por su `aria-label` (y todos lo tienen);
 *  3. `/admin` y `(focus)` tienen UN `<main>` en el layout y sus páginas son `<div>`.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { leerFuente } from './lib/fuente'
import { dirname, join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const APP = join(RAIZ, 'app')

/**
 * LS478 · Cada archivo de app/ y components/ se analizaba una vez por pantalla que lo importa (y dos veces por pantalla: una por prueba).
 * El resultado depende solo de la ruta o del texto: se guarda dentro de este archivo de prueba. Las pruebas ven lo mismo.
 */
function memo<A, R>(f: (a: A) => R): (a: A) => R {
  const guardado = new Map<A, R>()
  return (a) => {
    if (!guardado.has(a)) guardado.set(a, f(a))
    return guardado.get(a) as R
  }
}

const rel = (r: string) => relative(RAIZ, r).split(sep).join('/')

const analizar = (ruta: string) => ts.createSourceFile(ruta, leerFuente(ruta, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

/** Cuántos <main> o role="main" dibuja el archivo (JSX real: los comentarios y los strings no cuentan). */
function calcularMains(fuente: string): number {
  const sf = ts.createSourceFile('x.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let n = 0
  const visitar = (nodo: ts.Node) => {
    if (ts.isJsxOpeningElement(nodo) || ts.isJsxSelfClosingElement(nodo)) {
      if (nodo.tagName.getText(sf) === 'main') n++
      for (const a of nodo.attributes.properties) {
        if (ts.isJsxAttribute(a) && a.name.getText(sf) === 'role' && a.initializer && ts.isStringLiteral(a.initializer) && a.initializer.text === 'main') n++
      }
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(sf)
  return n
}

export const contarMains = memo(calcularMains)

/** Las etiquetas de los <nav>: el texto de `aria-label` (string o expresión), o `null` si no tiene. */
function calcularEtiquetas(fuente: string): (string | null)[] {
  const sf = ts.createSourceFile('x.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: (string | null)[] = []
  const visitar = (nodo: ts.Node) => {
    if ((ts.isJsxOpeningElement(nodo) || ts.isJsxSelfClosingElement(nodo)) && nodo.tagName.getText(sf) === 'nav') {
      const attr = nodo.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === 'aria-label')
      salida.push(attr && ts.isJsxAttribute(attr) && attr.initializer ? attr.initializer.getText(sf).replace(/^\{|\}$/g, '').replace(/^"|"$/g, '') : null)
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(sf)
  return salida
}

export const etiquetasDeNav = memo(calcularEtiquetas)

/** Los archivos locales (`@/` o relativos) que importa un archivo, dentro de `app/` y `components/`. */
function leerImportados(ruta: string): string[] {
  const salida: string[] = []
  const sf = analizar(ruta)
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier)) continue
    const esp = s.moduleSpecifier.text
    let base: string | null = null
    if (esp.startsWith('@/')) base = join(RAIZ, esp.slice(2))
    else if (esp.startsWith('.')) base = join(dirname(ruta), esp)
    if (!base) continue
    const rutaRel = rel(base)
    if (!/^(app|components)\//.test(rutaRel)) continue
    for (const c of [`${base}.tsx`, join(base, 'index.tsx')]) if (existsSync(c)) salida.push(c)
  }
  return salida
}

/**
 * Imports que son una rama distinta de un `if` (el otro marco se dibuja en lugar de éste, no junto), con el motivo: `archivo que importa -> archivo importado`.
 */
const RAMA_ALTERNATIVA: Record<string, string> = {
  'app/(publica)/layout.tsx -> app/(entrada)/layout.tsx': 'Sin sesión dibuja el marco de la entrada; con sesión, el caparazón. Nunca los dos.',
}

const importados = memo(leerImportados)

function cierre(inicio: string[]): string[] {
  const vistos = new Set<string>()
  const pendientes = [...inicio]
  while (pendientes.length) {
    const ruta = pendientes.pop()!
    if (vistos.has(ruta) || /\.test\.tsx$/.test(ruta)) continue
    vistos.add(ruta)
    pendientes.push(...importados(ruta).filter((i) => !(`${rel(ruta)} -> ${rel(i)}` in RAMA_ALTERNATIVA)))
  }
  return [...vistos]
}

/**
 * Componentes que dibujan un `<main>` alternativo, nunca junto al de la sección, con el motivo. No se cuentan en la pantalla que los
 * importa porque no aparecen a la vez que el de su marco.
 */
const MAIN_ALTERNATIVO: Record<string, string> = {
  'components/quiz-engine.tsx': 'LS5: el cuestionario a pantalla completa (QuizOverlay) es su propio landmark; el del caparazón queda inerte y sin rol.',
  'components/results-screen.tsx': 'LS5: igual que el cuestionario, los resultados a pantalla completa.',
  'components/onboarding-gate.tsx': 'Mientras no terminó el alta reemplaza a todo el contenido (no se dibuja junto a la página).',
  'components/layout/pagina-no-encontrada.tsx': 'Usa role="main" solo cuando no tiene marco (lo decide en el navegador con `closest(main)`).',
}

/** Los `<nav>` duplicados que se excluyen entre sí por CSS (uno solo está a la vista), con el motivo. */
const NAV_EXCLUYENTES: Record<string, string> = {
  'components/admin/nav-admin.tsx': 'Las pestañas del celular (`md:hidden`) y la barra lateral (`hidden md:flex`) nunca se ven juntas.',
}

function recorrer(dir: string, nombre: RegExp, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) recorrer(ruta, nombre, salida)
    else if (nombre.test(n)) salida.push(ruta)
  }
  return salida
}

const paginas = recorrer(APP, /^page\.tsx$/)

/** Los layouts que envuelven una página, de la raíz hacia abajo. */
function layoutsDe(pagina: string): string[] {
  const salida: string[] = []
  let dir = dirname(pagina)
  while (dir.startsWith(APP)) {
    const l = join(dir, 'layout.tsx')
    if (existsSync(l)) salida.unshift(l)
    if (dir === APP) break
    dir = dirname(dir)
  }
  return salida
}

const textoDe = memo((a: string) => leerFuente(a, 'utf8'))
const mainsDe = (archivos: string[]) => archivos.filter((a) => !(rel(a) in MAIN_ALTERNATIVO)).map((a) => ({ a: rel(a), n: contarMains(textoDe(a)) })).filter((x) => x.n > 0)

describe('LS411 · los contadores (autotest)', () => {
  it('cuentan <main> y role="main" de verdad, no comentarios ni strings', () => {
    expect(contarMains('export const A = () => <main>hola</main>')).toBe(1)
    expect(contarMains('export const A = () => <div role="main">hola</div>')).toBe(1)
    expect(contarMains('// <main>\nexport const A = () => <div>{"<main>"}</div>')).toBe(0)
    expect(contarMains("export const A = () => <><main /><main /></>")).toBe(2)
  })
  it('leen las etiquetas de los <nav>', () => {
    expect(etiquetasDeNav('const A = () => <nav aria-label="Principal" />')).toEqual(['Principal'])
    expect(etiquetasDeNav('const A = () => <nav aria-label={T.x} />')).toEqual(['T.x'])
    expect(etiquetasDeNav('const A = () => <nav className="a" />')).toEqual([null])
  })
})

describe('LS411 · un solo <main> por pantalla', () => {
  it('encuentra las pantallas', () => {
    expect(paginas.length).toBeGreaterThan(40)
  })

  for (const pagina of paginas) {
    it(`${rel(pagina)}: exactamente un <main> entre sus layouts, ella y lo que importan`, () => {
      const total = mainsDe(cierre([...layoutsDe(pagina), pagina]))
      const suma = total.reduce((s, x) => s + x.n, 0)
      expect(suma, `esta pantalla dibuja ${suma} <main>: ${JSON.stringify(total)}`).toBe(1)
    })
  }

  it('las ramas alternativas existen: cada una importa de verdad al otro marco', () => {
    for (const clave of Object.keys(RAMA_ALTERNATIVA)) {
      const [de, a] = clave.split(' -> ')
      expect(importados(join(RAIZ, de)).map(rel), `${de} ya no importa ${a}: sacalo de la lista`).toContain(a)
      expect(contarMains(leerFuente(join(RAIZ, a), 'utf8')) + mainsDe(cierre([join(RAIZ, a)])).reduce((s, x) => s + x.n, 0), `${a} no dibuja un <main>`).toBeGreaterThan(0)
    }
  })

  it('los alternativos de la lista existen y siguen dibujando un <main> (sin sobrantes)', () => {
    for (const ruta of Object.keys(MAIN_ALTERNATIVO)) {
      expect(existsSync(join(RAIZ, ruta)), `${ruta} ya no existe`).toBe(true)
      expect(contarMains(leerFuente(join(RAIZ, ruta), 'utf8')) + (ruta.includes('pagina-no-encontrada') ? 1 : 0), `${ruta} ya no dibuja un <main>: sacalo de la lista`).toBeGreaterThan(0)
    }
  })
})

describe('LS411 · /admin y (focus): el <main> es del layout', () => {
  for (const layout of ['app/admin/layout.tsx', 'app/(focus)/layout.tsx']) {
    it(`${layout} tiene el <main id="contenido" tabIndex={-1}> y las páginas de su sección no tienen ninguno`, () => {
      const fuente = leerFuente(join(RAIZ, layout), 'utf8')
      expect(contarMains(fuente)).toBe(1)
      expect(fuente).toMatch(/<main id="contenido" tabIndex=\{-1\}/)
      const seccion = dirname(join(RAIZ, layout))
      for (const p of paginas.filter((x) => x.startsWith(seccion + sep))) {
        expect(mainsDe(cierre([p]).filter((a) => a !== join(RAIZ, layout))), rel(p)).toEqual([])
      }
    })
  }
})

describe('LS411 · los <nav> se distinguen', () => {
  it('todo <nav> de app/ y components/ tiene aria-label', () => {
    const sin: string[] = []
    for (const archivo of [...recorrer(APP, /\.tsx$/), ...recorrer(join(RAIZ, 'components'), /\.tsx$/)]) {
      if (/\.test\.tsx$/.test(archivo)) continue
      const etiquetas = etiquetasDeNav(leerFuente(archivo, 'utf8'))
      etiquetas.forEach((e) => e === null && sin.push(rel(archivo)))
    }
    expect(sin).toEqual([])
  })

  for (const pagina of paginas) {
    it(`${rel(pagina)}: sus <nav> tienen etiquetas distintas`, () => {
      const vistas = new Map<string, string>()
      const repetidas: string[] = []
      for (const archivo of cierre([...layoutsDe(pagina), pagina])) {
        if (rel(archivo) in NAV_EXCLUYENTES) continue
        for (const e of etiquetasDeNav(leerFuente(archivo, 'utf8'))) {
          if (!e) continue
          // La misma constante en dos archivos es la misma etiqueta; en el mismo archivo dos veces, también.
          if (vistas.has(e)) repetidas.push(`${e} (${vistas.get(e)} y ${rel(archivo)})`)
          else vistas.set(e, rel(archivo))
        }
      }
      expect(repetidas).toEqual([])
    })
  }

  it('las excepciones de <nav> existen y siguen repitiendo etiqueta (sin sobrantes)', () => {
    for (const ruta of Object.keys(NAV_EXCLUYENTES)) {
      const e = etiquetasDeNav(leerFuente(join(RAIZ, ruta), 'utf8'))
      expect(new Set(e).size, `${ruta} ya no repite etiqueta: sacalo de la lista`).toBeLessThan(e.length)
    }
  })
})
