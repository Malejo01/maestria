import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

/**
 * LS467 · Qué claves de `lib/textos.ts` nadie usa, con el compilador de TypeScript.
 *
 * Una clave (`OBJETO.sub.clave`) está en uso si algún archivo la alcanza por una cadena de propiedades desde el import
 * (`T.sub.clave`, `T['sub']`), por un alias (`const P = T.sub` y después `P.clave`; `const { clave } = T.sub`), o si el objeto que
 * la contiene «se escapa» (`Object.keys(T.tipos)`, `T.tipos[x]` con `x` variable, `{ ...T.sub }`, pasar `T.sub` como argumento):
 * ahí se da por usado todo lo de adentro y se informa como dinámico (dudoso).
 */
export interface Nodo {
  ruta: string
  hoja: boolean
  hijos: Nodo[]
  /** El texto de la hoja si es un string literal (LS482: para saber si la ayuda lo cita). */
  valor?: string
}
export interface Resultado {
  /** Hojas que nadie alcanza, por ruta `EXPORT.sub.clave`. */
  sinUso: string[]
  /** Rutas cuyo contenido se da por usado porque el objeto se escapa o se indexa con una variable. */
  dinamicas: string[]
  /** Exportaciones que ningún archivo importa. */
  exportacionesSinImportar: string[]
  totalHojas: number
}

function recorrer(dir: string, conTests: boolean, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.') || n === 'dist') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) recorrer(p, conTests, salida)
    else if (/\.(ts|tsx|mts|cts|js|jsx|mjs)$/.test(n) && (conTests || !/\.(test|spec)\.[tj]sx?$/.test(n)) && !/\.d\.ts$/.test(n)) salida.push(p)
  }
  return salida
}

/** El árbol de claves de cada `export const X = { … }`. */
export function arbolDeTextos(fuente: string): Map<string, Nodo> {
  const sf = ts.createSourceFile('textos.ts', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const raiz = new Map<string, Nodo>()
  const sinComillas = (e: ts.Expression): ts.Expression => {
    let x = e
    while (ts.isAsExpression(x) || ts.isParenthesizedExpression(x) || ts.isSatisfiesExpression(x)) x = x.expression
    return x
  }
  const construir = (ruta: string, e: ts.Expression): Nodo => {
    const x = sinComillas(e)
    if (!ts.isObjectLiteralExpression(x)) {
      const valor = ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) ? x.text : undefined
      return { ruta, hoja: true, hijos: [], valor }
    }
    const hijos: Nodo[] = []
    for (const p of x.properties) {
      if (ts.isPropertyAssignment(p)) {
        const n = p.name
        const clave = ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNumericLiteral(n) ? n.text : null
        if (clave !== null) hijos.push(construir(`${ruta}.${clave}`, p.initializer))
      } else if (ts.isShorthandPropertyAssignment(p)) hijos.push({ ruta: `${ruta}.${p.name.text}`, hoja: true, hijos: [] })
      else if (ts.isMethodDeclaration(p) && p.name && ts.isIdentifier(p.name)) hijos.push({ ruta: `${ruta}.${p.name.text}`, hoja: true, hijos: [] })
    }
    return { ruta, hoja: false, hijos }
  }
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st) || !st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue
    for (const d of st.declarationList.declarations) {
      if (ts.isIdentifier(d.name) && d.initializer) {
        const nodo = construir(d.name.text, d.initializer)
        if (!nodo.hoja) raiz.set(d.name.text, nodo)
      }
    }
  }
  return raiz
}

interface Alias {
  exp: string
  ruta: string[]
}

/** Marca de uso de un archivo. `todo` = el subárbol entero se escapa. */
function usosDelArchivo(nombre: string, fuente: string, exportaciones: Set<string>, usos: Set<string>, escapes: Set<string>, interno = false) {
  const sf = ts.createSourceFile(nombre, fuente, ts.ScriptTarget.Latest, true, nombre.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  // Un mismo nombre puede ser dos cosas en dos funciones del archivo (`T` del import y `const T = OTRO.meta`): se resuelven todas,
  // y se marca de más antes que de menos.
  const aliasMulti = new Map<string, Alias[]>()
  const alias = {
    set(nombre: string, a: Alias) {
      const lista = aliasMulti.get(nombre) ?? []
      if (!lista.some((x) => x.exp === a.exp && x.ruta.join('.') === a.ruta.join('.'))) lista.push(a)
      aliasMulti.set(nombre, lista)
    },
    has: (nombre: string) => aliasMulti.has(nombre),
    todos: (nombre: string) => aliasMulti.get(nombre) ?? [],
  }
  let importa = false
  // Dentro de `lib/textos.ts` cada exportación se nombra directo: unas claves se arman a partir de otras.
  if (interno) {
    for (const e of exportaciones) alias.set(e, { exp: e, ruta: [] })
    importa = true
  }
  for (const st of sf.statements) {
    if (interno) break
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && /(^|\/)textos$/.test(st.moduleSpecifier.text)) {
      const nb = st.importClause?.namedBindings
      if (nb && ts.isNamedImports(nb)) {
        for (const e of nb.elements) {
          const original = (e.propertyName ?? e.name).text
          if (exportaciones.has(original)) {
            alias.set(e.name.text, { exp: original, ruta: [] })
            importa = true
          }
        }
      } else if (nb && ts.isNamespaceImport(nb)) {
        // `import * as X`: todo lo que se alcance por X.OBJETO se resuelve abajo con el prefijo del namespace.
        alias.set(`*${nb.name.text}`, { exp: '*', ruta: [] })
        importa = true
      }
    }
  }
  if (!importa) {
    // Re-exportaciones y `import()` dinámicos: el archivo se inspecciona por texto más abajo.
    return
  }

  /** Resuelve una expresión a (export, ruta) si arranca en un alias; devuelve también el nodo donde termina la cadena. */
  const resolver = (e: ts.Expression): { a: Alias; fin: ts.Expression; dinamico: boolean }[] => {
    const cadena: ts.Expression[] = []
    let x: ts.Expression = e
    while (true) {
      if (ts.isPropertyAccessExpression(x) || ts.isElementAccessExpression(x)) {
        cadena.unshift(x)
        x = ts.isPropertyAccessExpression(x) ? x.expression : x.expression
      } else if (ts.isNonNullExpression(x) || ts.isParenthesizedExpression(x) || ts.isAsExpression(x)) x = x.expression
      else break
    }
    if (!ts.isIdentifier(x)) return []
    const salida: { a: Alias; fin: ts.Expression; dinamico: boolean }[] = []
    const bases: { exp: string; ruta: string[]; inicio: number }[] = alias.todos(x.text).map((b) => ({ exp: b.exp, ruta: [...b.ruta], inicio: 0 }))
    if (alias.todos('*' + x.text).length && cadena.length && ts.isPropertyAccessExpression(cadena[0])) bases.push({ exp: cadena[0].name.text, ruta: [], inicio: 1 })
    for (const b of bases) {
      const ruta = b.ruta
      let dinamico = false
      let fin: ts.Expression = x
      for (let i = b.inicio; i < cadena.length; i++) {
        const c = cadena[i]
        fin = c
        if (ts.isPropertyAccessExpression(c)) ruta.push(c.name.text)
        else {
          const arg = (c as ts.ElementAccessExpression).argumentExpression
          if (ts.isStringLiteralLike(arg) || ts.isNumericLiteral(arg)) ruta.push(arg.text)
          else {
            dinamico = true
            break
          }
        }
      }
      salida.push({ a: { exp: b.exp, ruta }, fin, dinamico })
    }
    return salida
  }

  // 1) alias por `const A = T.sub` y `const { a, b: c } = T.sub` (varias pasadas: un alias puede apoyarse en otro).
  const declaraciones: ts.VariableDeclaration[] = []
  const buscar = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && n.initializer) declaraciones.push(n)
    ts.forEachChild(n, buscar)
  }
  buscar(sf)
  for (let pasada = 0; pasada < 4; pasada++) {
    for (const d of declaraciones) {
      for (const r of resolver(d.initializer!)) {
      if (r.dinamico) continue
      if (ts.isIdentifier(d.name)) {
        // Solo un alias si la cadena termina justo en la inicialización (no es una llamada ni un cálculo).
        let ini: ts.Expression = d.initializer!
        while (ts.isParenthesizedExpression(ini) || ts.isAsExpression(ini) || ts.isNonNullExpression(ini)) ini = ini.expression
        if (ts.isPropertyAccessExpression(ini) || ts.isElementAccessExpression(ini) || ts.isIdentifier(ini)) {
          alias.set(d.name.text, r.a)
          // `export const TR = T.sub.x`: otros archivos usan TR, y esta lectura no los sigue; se da el objeto por usado.
          const lista = d.parent?.parent
          if (lista && ts.isVariableStatement(lista) && lista.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) escapes.add([r.a.exp, ...r.a.ruta].join('.'))
        }
      } else if (ts.isObjectBindingPattern(d.name)) {
        for (const el of d.name.elements) {
          if (el.dotDotDotToken) {
            escapes.add([r.a.exp, ...r.a.ruta].join('.'))
            continue
          }
          const clave = el.propertyName && (ts.isIdentifier(el.propertyName) || ts.isStringLiteral(el.propertyName)) ? el.propertyName.text : ts.isIdentifier(el.name) ? el.name.text : null
          if (clave === null) continue
          const ruta = [...r.a.ruta, clave]
          usos.add([r.a.exp, ...ruta].join('.'))
          if (ts.isIdentifier(el.name)) alias.set(el.name.text, { exp: r.a.exp, ruta })
        }
      }
      }
    }
  }

  // 2) cada cadena maximal que arranca en un alias.
  const visitar = (n: ts.Node) => {
    if (ts.isIdentifier(n) && !ts.isImportSpecifier(n.parent)) {
      const esElDeUnaDeclaracion = ts.isVariableDeclaration(n.parent) && n.parent.name === n
      const esNombreDeAcceso = ts.isPropertyAccessExpression(n.parent) && n.parent.name === n
      if (!esElDeUnaDeclaracion && !esNombreDeAcceso && (alias.has(n.text) || alias.has('*' + n.text))) {
        // Subir por la cadena de accesos.
        let tope: ts.Node = n
        while (
          (ts.isPropertyAccessExpression(tope.parent) && tope.parent.expression === tope) ||
          (ts.isElementAccessExpression(tope.parent) && tope.parent.expression === tope) ||
          ts.isNonNullExpression(tope.parent) ||
          ts.isParenthesizedExpression(tope.parent) ||
          (ts.isAsExpression(tope.parent) && tope.parent.expression === tope)
        )
          tope = tope.parent
        for (const r of resolver(tope as ts.Expression)) {
          const clave = [r.a.exp, ...r.a.ruta].join('.')
          if (r.a.exp !== '*') {
            usos.add(clave)
            if (r.dinamico) escapes.add(clave)
            else {
              // Termina en un objeto sin seguir: se escapa (si no es la declaración de un alias ni una llamada).
              const esAliasDeclarado = ts.isVariableDeclaration(tope.parent) && tope.parent.initializer === tope
              if (!esAliasDeclarado) escapes.add(`?${clave}`)
            }
          }
        }
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
}

/**
 * LS482 · Lo que la ayuda (`content/ayuda/*.md`) cita de la interfaz: las **negritas** y las «citas». `tests/ayuda-al-dia.test.ts` exige
 * que existan en `lib/textos.ts`, así que una clave que solo cita la ayuda no está muerta. Se compara el texto, no la clave.
 */
export function citasDeLaAyuda(raiz: string): Set<string> {
  const carpeta = path.join(raiz, 'content/ayuda')
  const citas = new Set<string>()
  let nombres: string[] = []
  try {
    nombres = readdirSync(carpeta).filter((n) => n.endsWith('.md'))
  } catch {
    return citas
  }
  for (const n of nombres) {
    const md = readFileSync(path.join(carpeta, n), 'utf8')
    for (const m of md.matchAll(/\*\*([^*\n]+)\*\*|«([^»\n]+)»/g)) citas.add((m[1] ?? m[2]).trim())
  }
  return citas
}

export function analizar(raiz: string, opciones: { incluirTests?: boolean } = {}): Resultado {
  const fuenteTextos = readFileSync(path.join(raiz, 'lib/textos.ts'), 'utf8')
  const arbol = arbolDeTextos(fuenteTextos)
  const exportaciones = new Set([...arbol.keys(), 'contar', 'vocabularioDe', 'TAMANO_DE_TAREA'])
  const usos = new Set<string>()
  const escapes = new Set<string>()
  const importadas = new Set<string>()
  const carpetas = ['app', 'components', 'lib', 'hooks', 'scripts'].map((c) => path.join(raiz, c))
  const sueltos = readdirSync(raiz).filter((n) => /\.(ts|tsx|mjs)$/.test(n) && !/\.test\./.test(n)).map((n) => path.join(raiz, n))
  const archivos = [...(opciones.incluirTests ? ['tests', 'e2e'] : []).map((c) => path.join(raiz, c)).filter((c) => { try { return statSync(c).isDirectory() } catch { return false } }).flatMap((c) => recorrer(c, true)), ...carpetas.filter((c) => { try { return statSync(c).isDirectory() } catch { return false } }).flatMap((c) => recorrer(c, !!opciones.incluirTests)), ...sueltos]
  for (const f of archivos) {
    if (path.relative(raiz, f).split(path.sep).join('/') === 'lib/textos.ts') continue
    const fuente = readFileSync(f, 'utf8')
    if (!/textos['"]/.test(fuente)) continue
    usosDelArchivo(path.relative(raiz, f), fuente, exportaciones, usos, escapes)
  }
  // Las claves que se arman a partir de otras dentro del propio `lib/textos.ts` están en uso.
  usosDelArchivo('lib/textos.ts', fuenteTextos, exportaciones, usos, escapes, true)
  // Usar `T.a.b.map(...)` es usar `T.a.b` (y `T.a`): los prefijos también cuentan.
  for (const u of [...usos]) {
    const partes = u.split('.')
    for (let i = 1; i < partes.length; i++) usos.add(partes.slice(0, i).join('.'))
  }
  for (const u of usos) importadas.add(u.split('.')[0])

  const porRuta = new Map<string, Nodo>()
  const indexar = (n: Nodo) => {
    porRuta.set(n.ruta, n)
    n.hijos.forEach(indexar)
  }
  arbol.forEach(indexar)
  // Un objeto que se escapa (o que se indexa con una variable) da por usado todo lo de adentro; una hoja que se llama no.
  const dinamicas = new Set<string>()
  for (const e of escapes) {
    const ruta = e.replace(/^\?/, '')
    const nodo = porRuta.get(ruta)
    if (nodo && !nodo.hoja) dinamicas.add(ruta)
  }
  const cubierto = (ruta: string) => {
    for (const d of dinamicas) if (ruta === d || ruta.startsWith(d + '.')) return true
    return false
  }
  const citadas = citasDeLaAyuda(raiz)
  const sinUso: string[] = []
  let total = 0
  const recorrerArbol = (n: Nodo) => {
    if (n.hoja) {
      total++
      if (!usos.has(n.ruta) && !cubierto(n.ruta) && !(n.valor && citadas.has(n.valor.trim()))) sinUso.push(n.ruta)
    } else for (const h of n.hijos) recorrerArbol(h)
  }
  for (const n of arbol.values()) recorrerArbol(n)
  return {
    sinUso,
    dinamicas: [...dinamicas].sort(),
    exportacionesSinImportar: [...arbol.keys()].filter((k) => ![...usos].some((u) => u.split('.')[0] === k) && ![...dinamicas].some((d) => d.split('.')[0] === k)),
    totalHojas: total,
  }
}
