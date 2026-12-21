// CT1 · Qué exportaciones de lib/textos.ts alcanza el grafo de cliente de cada pantalla. Lógica pura: sin tocar el disco.
// La usa scripts/qa/textos-por-pantalla.mjs. Se parsea con el compilador de `typescript` (ya instalado), sin regex sobre el código.
import ts from 'typescript'
import { gzipSync } from 'node:zlib'

const EXTENSIONES = ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs']

function leerFuente(fuente, nombre = 'x.tsx') {
  return ts.createSourceFile(nombre, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}

const tieneExport = (n) => (ts.getModifiers?.(n) ?? n.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)

/**
 * Bytes del texto sin comentarios ni sangría ni espacios sobrantes (aproxima lo que queda después de minificar):
 * se escanean los tokens y se unen con un espacio solo cuando dos de ellos se pegarían.
 * @param {string} texto
 */
export function bytesCompactos(texto) {
  const sc = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, texto)
  let salida = ''
  let previo = ''
  for (let t = sc.scan(); t !== ts.SyntaxKind.EndOfFileToken; t = sc.scan()) {
    const tk = sc.getTokenText()
    if (/[\w$]$/.test(previo) && /^[\w$]/.test(tk)) salida += ' '
    salida += tk
    previo = tk
  }
  return Buffer.byteLength(salida)
}

/**
 * Cada `export const|function|class|enum` del archivo, con su tamaño en bytes de fuente y comprimido.
 * Los tipos (`export type|interface`) no cuentan: se borran al compilar.
 * @param {string} fuente
 * @returns {{ nombre: string, bytes: number, gz: number, texto: string }[]}
 */
export function exportacionesDeTextos(fuente) {
  const sf = leerFuente(fuente)
  const salida = []
  const agregar = (nombre, nodo) => {
    const texto = fuente.slice(nodo.getStart(sf), nodo.getEnd())
    salida.push({ nombre, bytes: Buffer.byteLength(texto), compacto: bytesCompactos(texto), gz: gzipSync(texto).length, texto })
  }
  for (const st of sf.statements) {
    if (!tieneExport(st)) continue
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) agregar(d.name.text, d)
    } else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) && st.name) {
      agregar(st.name.text, st)
    }
  }
  return salida
}

/**
 * Peso de un conjunto de exportaciones: bytes de fuente y gzip del conjunto junto (no la suma de los gzip sueltos).
 * @param {{ nombre: string, bytes: number, texto: string }[]} exportaciones
 * @param {Iterable<string>} nombres
 */
export function pesoDeConjunto(exportaciones, nombres) {
  const set = new Set(nombres)
  const elegidas = exportaciones.filter((e) => set.has(e.nombre))
  const bytes = elegidas.reduce((a, e) => a + e.bytes, 0)
  const compacto = elegidas.reduce((a, e) => a + (e.compacto ?? e.bytes), 0)
  const gz = elegidas.length ? gzipSync(elegidas.map((e) => e.texto).join('\n')).length : 0
  return { cantidad: elegidas.length, bytes, compacto, gz }
}

/**
 * Los imports de un módulo.
 * @param {string} fuente
 * @returns {{ usaCliente: boolean, imports: { desde: string, nombres: string[], todo: boolean, diferido: boolean, reexporta: boolean }[] }}
 *  `nombres` son los nombres importados (los de origen, no los alias); `todo` = `import * as` / `export *` / `import()` sin nombres.
 *  Los imports de solo tipos se omiten (se borran al compilar).
 */
export function importsDeUnModulo(fuente) {
  const sf = leerFuente(fuente)
  let usaCliente = false
  for (const st of sf.statements) {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) {
      if (st.expression.text === 'use client') usaCliente = true
      continue
    }
    break
  }
  const imports = []
  const texto = (m) => (m && ts.isStringLiteral(m) ? m.text : null)
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st)) {
      const desde = texto(st.moduleSpecifier)
      if (!desde) continue
      const c = st.importClause
      if (c?.isTypeOnly) continue
      const nombres = []
      let todo = false
      if (c?.name) nombres.push('default')
      const nb = c?.namedBindings
      if (nb && ts.isNamespaceImport(nb)) todo = true
      else if (nb) for (const e of nb.elements) if (!e.isTypeOnly) nombres.push((e.propertyName ?? e.name).text)
      // `import './x'` (sin cláusula) se conserva: ejecuta el módulo.
      if (c && !todo && nombres.length === 0) continue
      imports.push({ desde, nombres, todo, diferido: false, reexporta: false })
    } else if (ts.isExportDeclaration(st) && st.moduleSpecifier) {
      const desde = texto(st.moduleSpecifier)
      if (!desde || st.isTypeOnly) continue
      const nombres = []
      let todo = false
      if (!st.exportClause) todo = true
      else if (ts.isNamespaceExport(st.exportClause)) todo = true
      else for (const e of st.exportClause.elements) if (!e.isTypeOnly) nombres.push((e.propertyName ?? e.name).text)
      imports.push({ desde, nombres, todo, diferido: false, reexporta: true })
    }
  }
  const visitar = (n) => {
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const desde = texto(n.arguments[0])
      if (desde) imports.push({ desde, nombres: [], todo: true, diferido: true, reexporta: false })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return { usaCliente, imports }
}

/**
 * Resolver de especificadores: `@/…` desde la raíz y `./`, `../` desde el archivo. Prueba extensiones e `index`.
 * @param {(ruta: string) => boolean} existe
 * @returns {(desde: string, spec: string) => string | undefined}
 */
export function resolverConArchivos(existe) {
  const unir = (base, rel) => {
    const partes = base.split('/').filter(Boolean)
    for (const p of rel.split('/')) {
      if (p === '' || p === '.') continue
      if (p === '..') partes.pop()
      else partes.push(p)
    }
    return partes.join('/')
  }
  return (desde, spec) => {
    let base
    if (spec.startsWith('@/')) base = spec.slice(2)
    else if (spec.startsWith('./') || spec.startsWith('../')) base = unir(desde.split('/').slice(0, -1).join('/'), spec)
    else return undefined // paquete de node_modules
    const candidatos = [base, ...EXTENSIONES.map((e) => base + e), ...EXTENSIONES.map((e) => `${base}/index${e}`)]
    return candidatos.find((c) => EXTENSIONES.some((e) => c.endsWith(e)) && existe(c))
  }
}

/**
 * La clausura de imports estáticos de cada pantalla, contando solo lo que baja al cliente.
 *
 * Una entrada (page o layout) es de servidor. El grafo de cliente arranca en los módulos `'use client'` que ella importa,
 * y desde ahí cuenta todo lo que alcanza por imports estáticos. Los `import()` quedan aparte, como diferidos.
 * Lo que solo importa un componente de servidor no cuenta.
 *
 * @param {string[]} entradas rutas relativas a la raíz (page.tsx y sus layouts)
 * @param {(ruta: string) => string | undefined} leer fuente del módulo (undefined si no existe)
 * @param {(desde: string, spec: string) => string | undefined} resolver
 * @param {string} [textos] ruta del módulo de textos
 * @returns {{ modulosCliente: Set<string>, nombres: Set<string>, todo: Set<string>, diferidos: Set<string>,
 *   pidenTextos: Set<string>, intermedios: Set<string>, reexportan: Set<string> }}
 *  `todo`: módulos de cliente con `import * as` o `export *` de los textos. `diferidos`: módulos que solo llegan por import().
 *  `pidenTextos`: módulos de cliente que importan los textos. `intermedios`: de esos, los que no son `'use client'`.
 *  `reexportan`: de esos, los que reexportan.
 *  `fronteras`: los módulos `'use client'` a los que se llega desde servidor (lo que lista el manifiesto del build).
 */
export function grafoDeCliente(entradas, leer, resolver, textos = 'lib/textos.ts') {
  const cache = new Map()
  const info = (ruta) => {
    if (!cache.has(ruta)) {
      const f = leer(ruta)
      cache.set(ruta, f === undefined ? null : importsDeUnModulo(f))
    }
    return cache.get(ruta)
  }
  const res = {
    modulosCliente: new Set(), nombres: new Set(), todo: new Set(), diferidos: new Set(),
    pidenTextos: new Set(), intermedios: new Set(), reexportan: new Set(), fronteras: new Set(),
  }
  const vistosServidor = new Set()
  const vistosCliente = new Set()
  const vistosDiferidos = new Set()

  const recorrerCliente = (ruta, diferido) => {
    const pila = [ruta]
    while (pila.length) {
      const r = pila.pop()
      const set = diferido ? vistosDiferidos : vistosCliente
      if (set.has(r)) continue
      set.add(r)
      if (diferido && vistosCliente.has(r)) continue
      if (!diferido) res.modulosCliente.add(r)
      const m = info(r)
      if (!m) continue
      for (const i of m.imports) {
        const destino = resolver(r, i.desde)
        if (!destino) continue
        const dif = diferido || i.diferido
        if (destino === textos) {
          if (dif) {
            if (i.todo) res.diferidos.add('*')
            for (const n of i.nombres) res.diferidos.add(n)
            continue
          }
          res.pidenTextos.add(r)
          if (!m.usaCliente) res.intermedios.add(r)
          if (i.reexporta) res.reexportan.add(r)
          if (i.todo) res.todo.add(r)
          for (const n of i.nombres) res.nombres.add(n)
          continue
        }
        if (i.diferido) {
          if (!vistosCliente.has(destino)) recorrerCliente(destino, true)
        } else pila.push(destino)
      }
    }
  }

  const recorrerServidor = (ruta) => {
    const pila = [ruta]
    while (pila.length) {
      const r = pila.pop()
      if (vistosServidor.has(r)) continue
      vistosServidor.add(r)
      const m = info(r)
      if (!m) continue
      if (m.usaCliente) {
        res.fronteras.add(r)
        recorrerCliente(r, false)
        continue
      }
      for (const i of m.imports) {
        const destino = resolver(r, i.desde)
        if (destino && destino !== textos) pila.push(destino)
      }
    }
  }

  for (const e of entradas) recorrerServidor(e)
  // Un módulo que llegó por import() y también estático no es diferido.
  for (const m of res.modulosCliente) vistosDiferidos.delete(m)
  return res
}

/**
 * Resumen por ruta y techo de ahorro.
 * El techo de una ruta son los bytes del conjunto que usa el cliente de alguna ruta y que ella no usa: lo máximo que un
 * archivo partido por contexto podría sacarle. Una ruta con `import * as` alcanza todo, y su techo es 0.
 *
 * @param {Map<string, { nombres: Set<string>, todo: Set<string> | string[] }>} rutas ruta -> alcance
 * @param {{ nombre: string, bytes: number, gz: number, texto: string }[]} exportaciones
 */
export function resumenPorRuta(rutas, exportaciones) {
  const todos = new Set(exportaciones.map((e) => e.nombre))
  const alcance = (r) => {
    const t = r.todo instanceof Set ? r.todo.size : r.todo.length
    return t > 0 ? new Set(todos) : new Set([...r.nombres].filter((n) => todos.has(n)))
  }
  const alcanzadasPorRuta = new Map([...rutas].map(([k, r]) => [k, alcance(r)]))
  const union = new Set()
  for (const s of alcanzadasPorRuta.values()) for (const n of s) union.add(n)
  const lista = [...alcanzadasPorRuta.values()]
  const comun = new Set(lista.length ? [...lista[0]].filter((n) => lista.every((s) => s.has(n))) : [])

  const porRuta = new Map()
  for (const [ruta, set] of alcanzadasPorRuta) {
    const sobra = [...union].filter((n) => !set.has(n))
    porRuta.set(ruta, {
      exportaciones: [...set].sort(),
      ...pesoDeConjunto(exportaciones, set),
      conTodo: (rutas.get(ruta).todo instanceof Set ? rutas.get(ruta).todo.size : rutas.get(ruta).todo.length) > 0,
      techo: { nombres: sobra.sort(), ...pesoDeConjunto(exportaciones, sobra) },
    })
  }
  return {
    porRuta,
    union: { nombres: [...union].sort(), ...pesoDeConjunto(exportaciones, union) },
    comun: { nombres: [...comun].sort(), ...pesoDeConjunto(exportaciones, comun) },
    soloServidor: { nombres: [...todos].filter((n) => !union.has(n)).sort(), ...pesoDeConjunto(exportaciones, [...todos].filter((n) => !union.has(n))) },
  }
}

/**
 * Escenario realista: el archivo partido en un trozo por contexto (alumno, docente, admin, público…) más uno común.
 * Una exportación que usan rutas de más de un contexto va al común. Lo que ahorra una ruta es lo que usan solo los otros contextos.
 *
 * @param {Map<string, { nombres: Set<string>, todo: Set<string> | string[] }>} rutas
 * @param {{ nombre: string, bytes: number, texto: string }[]} exportaciones
 * @param {(ruta: string) => string} contextoDe
 * @returns {Map<string, { contexto: string, nombres: string[], cantidad: number, bytes: number, gz: number }>} ruta -> ahorro
 */
export function ahorroPorContexto(rutas, exportaciones, contextoDe) {
  const todos = exportaciones.map((e) => e.nombre)
  const usosPorNombre = new Map()
  for (const [ruta, r] of rutas) {
    const t = r.todo instanceof Set ? r.todo.size : r.todo.length
    const set = t > 0 ? todos : [...r.nombres]
    for (const n of set) {
      if (!usosPorNombre.has(n)) usosPorNombre.set(n, new Set())
      usosPorNombre.get(n).add(contextoDe(ruta))
    }
  }
  const salida = new Map()
  for (const ruta of rutas.keys()) {
    const c = contextoDe(ruta)
    const sobra = [...usosPorNombre].filter(([, ctxs]) => !ctxs.has(c)).map(([n]) => n)
    salida.set(ruta, { contexto: c, nombres: sobra.sort(), ...pesoDeConjunto(exportaciones, sobra) })
  }
  return salida
}

/**
 * ¿Este archivo de test lee un archivo de textos del disco (no solo lo importa)?
 * Cuenta si tiene una cadena que termina en `textos.ts` o `textos` y una llamada a readFileSync/readFile/readdir.
 * @param {string} fuente
 */
export function leeElArchivoDeTextos(fuente) {
  const sf = leerFuente(fuente)
  let literal = false
  let lectura = false
  const visitar = (n) => {
    if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && /(^|\/)textos(\.ts)?$/.test(n.text)) literal = true
    if (ts.isCallExpression(n)) {
      const f = n.expression
      const nombre = ts.isIdentifier(f) ? f.text : ts.isPropertyAccessExpression(f) ? f.name.text : ''
      if (/^(readFileSync|readFile|createReadStream)$/.test(nombre)) lectura = true
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return literal && lectura
}

/** ¿El archivo nombra `textos.ts`? (lo que da `grep -l "textos\.ts"`) */
export function nombraLosTextos(fuente) {
  return /textos\.ts/.test(fuente)
}
