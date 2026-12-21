import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Una columna que es FK a `users(id)` recibe un id de usuario, nunca un email, un nombre visible ni nada
 * parecido. El bug original (hotfix #584): `crearInstitucionDelPortal(datos, admin.email ?? admin.displayName)`
 * escribía eso en `instituciones.creada_por` (FK desde la 066) y «Crear instituto» daba 500 en producción.
 *
 * La guardia lee las fuentes, sin base:
 *  1. Saca de `scripts/*.sql` las columnas `... REFERENCES users(id)` (tabla y columna). Se recalcula sola: una
 *     migración nueva con FK queda cubierta sin tocar este archivo.
 *  2. En `lib/` y `app/` (sin tests) busca los INSERT / UPDATE / ON CONFLICT DO UPDATE que escriben esas columnas
 *     y exige que la expresión interpolada no nombre `email`, `displayName`, `nombre`, `name` ni `correo`.
 *  3. Si esa expresión es un parámetro de una función, sigue a todos los llamadores (hasta 3 saltos) y exige lo mismo
 *     del argumento que pasan.
 */
const RAIZ = path.resolve(__dirname, '..')

/** Lo que nunca es un id de usuario. */
const NO_ES_ID = /email|displayname|nombre|name|correo/i

/**
 * Excepciones explícitas: `archivo|tabla.columna`. Hoy ninguna es necesaria; cada una que se agregue lleva su porqué.
 */
const EXCEPCIONES: Record<string, string> = {}

// ---------------------------------------------------------------------------------------------------------------
// 1. Columnas FK a users(id)
// ---------------------------------------------------------------------------------------------------------------

export type MapaFk = Map<string, Set<string>>

export function columnasFkAUsuarios(sqls: string[]): MapaFk {
  const fk: MapaFk = new Map()
  for (const crudo of sqls) {
    const sql = crudo.replace(/--[^\n]*/g, '')
    let tabla: string | null = null
    for (const l of sql.split('\n')) {
      const c = l.match(/CREATE TABLE(?: IF NOT EXISTS)?\s+(\w+)/i)
      if (c) tabla = c[1].toLowerCase()
      const a = l.match(/ALTER TABLE(?: IF EXISTS)?\s+(\w+)/i)
      if (a) tabla = a[1].toLowerCase()
      // `col TEXT ... REFERENCES users(id)` y `ADD COLUMN [IF NOT EXISTS] col TEXT ... REFERENCES users(id)`
      const m = l.match(/^\s*(?:ADD COLUMN(?:\s+IF NOT EXISTS)?\s+)?(\w+)\s+\w+\b[^,]*REFERENCES\s+(?:public\.)?users\b/i)
      if (m && tabla) {
        if (!fk.has(tabla)) fk.set(tabla, new Set())
        fk.get(tabla)!.add(m[1].toLowerCase())
      }
      // `FOREIGN KEY (col) REFERENCES users`
      const f = l.match(/FOREIGN KEY\s*\(\s*(\w+)\s*\)\s*REFERENCES\s+(?:public\.)?users\b/i)
      if (f && tabla) {
        if (!fk.has(tabla)) fk.set(tabla, new Set())
        fk.get(tabla)!.add(f[1].toLowerCase())
      }
    }
  }
  return fk
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Plantillas de texto (sql`...`) con sus expresiones
// ---------------------------------------------------------------------------------------------------------------

interface Plantilla {
  inicio: number
  texto: string // con marcas \u0001n\u0001 en lugar de cada ${...}
  exprs: string[]
}

const MARCA = /\u0001(\d+)\u0001/g

function escanear(src: string, i: number, hastaLlave: boolean, out: Plantilla[]): number {
  let prof = 1
  let j = i
  let ultimo = ''
  while (j < src.length) {
    const c = src[j]
    if (c === '/' && src[j + 1] === '/') {
      while (j < src.length && src[j] !== '\n') j++
      continue
    }
    if (c === '/' && src[j + 1] === '*') {
      j = src.indexOf('*/', j + 2)
      j = j < 0 ? src.length : j + 2
      continue
    }
    if (c === '/' && (ultimo === '' || '(,=:[!&|?{};'.includes(ultimo))) {
      // literal de regex
      j++
      let clase = false
      while (j < src.length) {
        if (src[j] === '\\') j += 2
        else if (src[j] === '[') { clase = true; j++ }
        else if (src[j] === ']') { clase = false; j++ }
        else if (src[j] === '/' && !clase) { j++; break }
        else j++
      }
      ultimo = ')'
      continue
    }
    if (c === '"' || c === "'") {
      j++
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1
      j++
      ultimo = c
      continue
    }
    if (c === '`') {
      j = plantilla(src, j, out)
      ultimo = '`'
      continue
    }
    if (hastaLlave) {
      if (c === '{') prof++
      else if (c === '}') {
        prof--
        if (prof === 0) return j
      }
    }
    if (!/\s/.test(c)) ultimo = c
    j++
  }
  return j
}

function plantilla(src: string, i: number, out: Plantilla[]): number {
  let j = i + 1
  let texto = ''
  const exprs: string[] = []
  while (j < src.length) {
    const c = src[j]
    if (c === '\\') {
      texto += c + (src[j + 1] ?? '')
      j += 2
      continue
    }
    if (c === '`') {
      out.push({ inicio: i, texto, exprs })
      return j + 1
    }
    if (c === '$' && src[j + 1] === '{') {
      const fin = escanear(src, j + 2, true, out)
      exprs.push(src.slice(j + 2, fin))
      texto += `\u0001${exprs.length - 1}\u0001`
      j = fin + 1
      continue
    }
    texto += c
    j++
  }
  return j
}

export function plantillas(src: string): Plantilla[] {
  const out: Plantilla[] = []
  escanear(src, 0, false, out)
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Sentencias que escriben columnas
// ---------------------------------------------------------------------------------------------------------------

/** Parte `texto` en las comas de nivel 0; corta si el paréntesis se cierra (nivel < 0). */
function partirComas(texto: string): string[] {
  const partes: string[] = []
  let prof = 0
  let ini = 0
  let comilla = ''
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comilla) {
      if (c === comilla) comilla = ''
      continue
    }
    if (c === "'") comilla = c
    else if (c === '(') prof++
    else if (c === ')') {
      prof--
      if (prof < 0) {
        partes.push(texto.slice(ini, i))
        return partes
      }
    } else if (c === ',' && prof === 0) {
      partes.push(texto.slice(ini, i))
      ini = i + 1
    }
  }
  partes.push(texto.slice(ini))
  return partes
}

function grupoBalanceado(texto: string, abre: number): { dentro: string; fin: number } | null {
  let prof = 0
  for (let i = abre; i < texto.length; i++) {
    if (texto[i] === '(') prof++
    else if (texto[i] === ')') {
      prof--
      if (prof === 0) return { dentro: texto.slice(abre + 1, i), fin: i + 1 }
    }
  }
  return null
}

/** Corta una lista `col = expr, ...` donde termina el SET (WHERE / FROM / RETURNING de nivel 0). */
function cuerpoDelSet(texto: string): string {
  let prof = 0
  const re = /[()]|\b(WHERE|FROM|RETURNING)\b/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(texto))) {
    if (m[0] === '(') prof++
    else if (m[0] === ')') prof--
    else if (prof === 0) return texto.slice(0, m.index)
    if (prof < 0) return texto.slice(0, m.index)
  }
  return texto
}

export interface Escritura {
  tabla: string
  columna: string
  valor: string // con marcas
  inicio: number // posición de la plantilla en el archivo
  exprs: string[]
}

const sinComentariosSql = (t: string) => t.replace(/--[^\n\u0001]*/g, (m) => (/\u0001/.test(m) ? m : ''))

export function escrituras(p: Plantilla): Escritura[] {
  const t = sinComentariosSql(p.texto)
  const res: Escritura[] = []
  const agregar = (tabla: string, columna: string, valor: string) =>
    res.push({ tabla: tabla.toLowerCase(), columna: columna.toLowerCase(), valor, inicio: p.inicio, exprs: p.exprs })

  // INSERT INTO t (cols) VALUES (...)[, (...)] | SELECT ...
  const reIns = /INSERT\s+INTO\s+(\w+)\s*\(/gi
  let m: RegExpExecArray | null
  const inserts: { tabla: string; pos: number }[] = []
  while ((m = reIns.exec(t))) {
    inserts.push({ tabla: m[1], pos: m.index })
    const colsG = grupoBalanceado(t, m.index + m[0].length - 1)
    if (!colsG) continue
    const cols = partirComas(colsG.dentro).map((c) => c.trim())
    const resto = t.slice(colsG.fin)
    const v = resto.match(/^\s*VALUES\s*/i)
    if (v) {
      let pos = colsG.fin + v[0].length
      for (;;) {
        const g = grupoBalanceado(t, pos + t.slice(pos).indexOf('('))
        if (!g || t.slice(pos).search(/\S/) !== t.slice(pos).indexOf('(')) break
        const vals = partirComas(g.dentro)
        cols.forEach((c, k) => vals[k] !== undefined && agregar(m![1], c, vals[k]))
        const sig = t.slice(g.fin).match(/^\s*,\s*/)
        if (!sig) break
        pos = g.fin + sig[0].length
      }
    } else {
      const s = resto.match(/^\s*SELECT\s+([\s\S]*?)\bFROM\b/i) ?? resto.match(/^\s*SELECT\s+([\s\S]*)$/i)
      if (s) {
        const vals = partirComas(s[1])
        cols.forEach((c, k) => vals[k] !== undefined && agregar(m![1], c, vals[k]))
      }
    }
  }

  // UPDATE t [alias] SET ...  y  ON CONFLICT ... DO UPDATE SET ...
  const reSet = /(?:\bUPDATE\s+(\w+)(?:\s+(?:AS\s+)?(?!SET\b)\w+)?|DO\s+UPDATE)\s+SET\b/gi
  while ((m = reSet.exec(t))) {
    let tabla = m[1]
    if (!tabla) {
      const previos = inserts.filter((x) => x.pos < m!.index)
      tabla = previos.length ? previos[previos.length - 1].tabla : ''
    }
    if (!tabla) continue
    const cuerpo = cuerpoDelSet(t.slice(m.index + m[0].length))
    for (const par of partirComas(cuerpo)) {
      const e = par.match(/^\s*(?:\w+\.)?(\w+)\s*=([\s\S]*)$/)
      if (e) agregar(tabla, e[1], e[2])
    }
  }
  return res
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Funciones, parámetros y llamadores
// ---------------------------------------------------------------------------------------------------------------

interface Parametro { nombre: string; destructurado: boolean; indice: number }
interface Funcion { nombre: string; inicio: number; params: Parametro[] }

function nombresDeParametros(lista: string): Parametro[] {
  const res: Parametro[] = []
  partirComasProfundas(lista).forEach((crudo, indice) => {
    const p = crudo.trim().replace(/^\.\.\./, '')
    if (!p) return
    if (p.startsWith('{')) {
      const cuerpo = p.slice(1, p.lastIndexOf('}'))
      for (const parte of partirComasProfundas(cuerpo)) {
        const n = parte.trim().match(/^(?:(\w+)\s*:\s*)?(\w+)/)
        // `a: b` renombra: el nombre local es b; si no, es el mismo.
        const prop = n ? parte.trim().match(/^(\w+)/)![1] : ''
        if (n) res.push({ nombre: n[2], destructurado: true, indice })
        void prop
      }
      return
    }
    const n = p.match(/^(\w+)/)
    if (n) res.push({ nombre: n[1], destructurado: false, indice })
  })
  return res
}

/** Comas de nivel 0 considerando (), [], {} y <>. */
function partirComasProfundas(texto: string): string[] {
  const partes: string[] = []
  let prof = 0
  let ini = 0
  let comilla = ''
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comilla) {
      if (c === '\\') i++
      else if (c === comilla) comilla = ''
      continue
    }
    if (c === "'" || c === '"' || c === '`') comilla = c
    else if ('([{<'.includes(c)) prof++
    else if (')]}>'.includes(c) && !(c === '>' && texto[i - 1] === '=')) prof--
    else if (c === ',' && prof === 0) {
      partes.push(texto.slice(ini, i))
      ini = i + 1
    }
  }
  partes.push(texto.slice(ini))
  return partes
}

function grupoDeCodigo(src: string, abre: number): { dentro: string; fin: number } | null {
  let prof = 0
  let comilla = ''
  for (let i = abre; i < src.length; i++) {
    const c = src[i]
    if (comilla) {
      if (c === '\\') i++
      else if (c === comilla) comilla = ''
      continue
    }
    if (c === "'" || c === '"' || c === '`') comilla = c
    else if (c === '(') prof++
    else if (c === ')') {
      prof--
      if (prof === 0) return { dentro: src.slice(abre + 1, i), fin: i + 1 }
    }
  }
  return null
}

export function funciones(src: string): Funcion[] {
  const res: Funcion[] = []
  const re = /(?:\bfunction\s+(\w+)\s*(?:<[^>(]*>)?\s*\(|\bconst\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:<[^>(]*>\s*)?\()/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const g = grupoDeCodigo(src, m.index + m[0].length - 1)
    if (!g) continue
    res.push({ nombre: m[1] ?? m[2], inicio: m.index, params: nombresDeParametros(g.dentro) })
  }
  return res
}

/** Argumentos de cada llamada `nombre(...)` (sin la definición). */
/** Tapa con espacios los comentarios de bloque y de línea (sin cambiar posiciones) para no ver llamadas en un JSDoc. */
function sinComentarios(src: string): string {
  const tapar = (m: string) => m.replace(/[^\n]/g, ' ')
  return src.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, tapar).replace(/(^|\s)\/\/[^\n]*/g, tapar)
}

function llamadas(crudo: string, nombre: string): { args: string[]; linea: number; pos: number }[] {
  const src = sinComentarios(crudo)
  const res: { args: string[]; linea: number; pos: number }[] = []
  const re = new RegExp(`(?<![\\w.$])${nombre}\\s*(?:<[^>(]*>)?\\(`, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const antes = src.slice(Math.max(0, m.index - 12), m.index)
    if (/function\s+$/.test(antes)) continue
    const g = grupoDeCodigo(src, m.index + m[0].length - 1)
    if (!g) continue
    res.push({ args: partirComasProfundas(g.dentro.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')), linea: src.slice(0, m.index).split('\n').length, pos: m.index })
  }
  return res
}

/** Dentro de un literal de objeto `{ a, b: x }`, la expresión de la propiedad `prop`. */
function propiedadDeObjeto(objeto: string, prop: string): string | null {
  const o = objeto.trim()
  if (!o.startsWith('{')) return null
  for (const parte of partirComasProfundas(o.slice(1, o.lastIndexOf('}')))) {
    const p = parte.trim()
    const con = p.match(new RegExp(`^${prop}\\s*:([\\s\\S]*)$`))
    if (con) return con[1]
    if (p === prop) return prop
  }
  return null
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Análisis completo
// ---------------------------------------------------------------------------------------------------------------

const linea = (src: string, pos: number) => src.slice(0, pos).split('\n').length

export interface Hallazgo { donde: string; detalle: string }

/**
 * `fuentes`: ruta relativa -> código. `llamadores`: dónde buscar a quién llama a una función (lib, app y scripts).
 */
export function auditar(fuentes: Record<string, string>, fk: MapaFk, llamadores: Record<string, string> = fuentes): Hallazgo[] {
  const hallazgos: Hallazgo[] = []

  const seguir = (archivo: string, src: string, pos: number, ident: string, destino: string, profundidad: number, visto: Set<string>, prop?: string) => {
    if (profundidad > 3) return
    const fns = funciones(src)
    // la función más cercana (hacia atrás) que declara `ident` como parámetro
    const candidatas = fns.filter((f) => f.inicio <= pos && f.params.some((p) => p.nombre === ident)).sort((a, b) => b.inicio - a.inicio)
    const f = candidatas[0]
    if (!f) return
    const p = f.params.find((x) => x.nombre === ident)!
    const clave = `${archivo}:${f.nombre}:${p.indice}:${ident}`
    if (visto.has(clave)) return
    visto.add(clave)
    for (const [arch, codigo] of Object.entries(llamadores)) {
      for (const ll of llamadas(codigo, f.nombre)) {
        let arg = ll.args[p.indice]
        if (arg === undefined) continue
        if (p.destructurado) arg = propiedadDeObjeto(arg, ident) ?? ''
        else if (prop) arg = propiedadDeObjeto(arg, prop) ?? ''
        if (!arg) continue
        const donde = `${arch}:${ll.linea}`
        if (NO_ES_ID.test(arg)) {
          hallazgos.push({ donde, detalle: `${f.nombre}(…) pasa «${arg.trim().replace(/\s+/g, ' ')}» al parámetro «${ident}», que termina en ${destino}` })
          continue
        }
        const solo = arg.trim().match(/^(\w+)$/)
        if (solo) seguir(arch, codigo, ll.pos, solo[1], destino, profundidad + 1, visto)
      }
    }
  }

  for (const [archivo, src] of Object.entries(fuentes)) {
    for (const p of plantillas(src)) {
      for (const e of escrituras(p)) {
        if (!fk.get(e.tabla)?.has(e.columna)) continue
        const destino = `${e.tabla}.${e.columna}`
        if (EXCEPCIONES[`${archivo}|${destino}`]) continue
        const marcas = [...e.valor.matchAll(MARCA)].map((x) => e.exprs[Number(x[1])])
        const donde = `${archivo}:${linea(src, p.inicio)}`
        for (const expr of marcas) {
          if (NO_ES_ID.test(expr)) {
            hallazgos.push({ donde, detalle: `${destino} recibe «${expr.trim().replace(/\s+/g, ' ')}»` })
            continue
          }
          // identificadores sueltos de la expresión: ¿son parámetros de una función?
          for (const id of new Set(expr.match(/\b[a-zA-Z_]\w*\b/g) ?? [])) {
            seguir(archivo, src, p.inicio, id, destino, 1, new Set(), expr.match(new RegExp('\\b' + id + '\\??\\.(\\w+)'))?.[1])
          }
        }
      }
    }
  }
  return hallazgos
}

// ---------------------------------------------------------------------------------------------------------------
// Lectura del repo
// ---------------------------------------------------------------------------------------------------------------

function archivos(dir: string, filtro: (n: string) => boolean, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, filtro, salida)
    else if (filtro(n)) salida.push(p)
  }
  return salida
}

const esCodigo = (n: string) => /\.tsx?$/.test(n) && !/\.(test|spec)\.tsx?$/.test(n)
const rel = (f: string) => path.relative(RAIZ, f).replace(/\\/g, '/')
const leer = (dirs: string[]) => {
  const o: Record<string, string> = {}
  for (const d of dirs) for (const f of archivos(path.join(RAIZ, d), esCodigo)) o[rel(f)] = readFileSync(f, 'utf8')
  return o
}

const sqls = archivos(path.join(RAIZ, 'scripts'), (n) => n.endsWith('.sql')).map((f) => readFileSync(f, 'utf8'))
const fkReal = columnasFkAUsuarios(sqls)

describe('FK a users(id) siempre con un id (hotfix #584)', () => {
  it('encuentra las columnas FK en las migraciones', () => {
    const planas = [...fkReal].flatMap(([t, cs]) => [...cs].map((c) => `${t}.${c}`))
    expect(planas.length).toBeGreaterThanOrEqual(49)
    for (const esperada of ['instituciones.creada_por', 'invitaciones_institucion.creada_por', 'invitaciones_institucion.usada_por', 'classrooms.teacher_id', 'classroom_members.user_id', 'users.claimed_by_user_id', 'cursos_institucion.docente_id', 'referidos.referido_id']) {
      expect(planas).toContain(esperada)
    }
  })

  it('ninguna escritura de esas columnas recibe un email, un nombre visible o similar (ni por parámetro)', () => {
    const fuentes = leer(['lib', 'app'])
    const llamadores = leer(['lib', 'app', 'scripts'])
    const h = auditar(fuentes, fkReal, llamadores)
    expect(h.map((x) => `${x.donde}: ${x.detalle}`)).toEqual([])
  }, 60_000)

  it('realmente analiza escrituras (la guardia no está ciega)', () => {
    const fuentes = leer(['lib', 'app'])
    let n = 0
    for (const src of Object.values(fuentes)) for (const p of plantillas(src)) for (const e of escrituras(p)) if (fkReal.get(e.tabla)?.has(e.columna)) n++
    expect(n).toBeGreaterThan(100)
  }, 60_000)

  describe('autotest: el bug original se marca', () => {
    const fk = columnasFkAUsuarios(['CREATE TABLE instituciones (\n  id TEXT PRIMARY KEY,\n  creada_por TEXT REFERENCES users(id) ON DELETE SET NULL\n);'])
    const servidor = [
      '/** `creadaPor` es el id del usuario. */',
      'export async function crearInstitucionDelPortal(datos: Datos, creadaPor: string) {',
      '  await sql`INSERT INTO instituciones (id, nombre, creada_por) VALUES (${id}, ${datos.nombre}, ${creadaPor})`',
      '}',
    ].join('\n')

    it('marca al llamador que pasa admin.email ?? admin.displayName', () => {
      const ruta = 'export async function POST() {\n  const r = await crearInstitucionDelPortal(datos, admin.email ?? admin.displayName)\n}'
      const h = auditar({ 'lib/s.ts': servidor, 'app/r.ts': ruta }, fk, { 'lib/s.ts': servidor, 'app/r.ts': ruta })
      expect(h).toHaveLength(1)
      expect(h[0].donde).toBe('app/r.ts:2')
      expect(h[0].detalle).toContain('instituciones.creada_por')
    })

    it('no marca al llamador que pasa admin.id', () => {
      const ruta = 'export async function POST() {\n  await crearInstitucionDelPortal(datos, admin.id)\n}'
      expect(auditar({ 'lib/s.ts': servidor, 'app/r.ts': ruta }, fk, { 'lib/s.ts': servidor, 'app/r.ts': ruta })).toEqual([])
    })

    it('marca la interpolación directa de un email, también en UPDATE y en ON CONFLICT', () => {
      const a = 'async function f(admin) { await sql`INSERT INTO instituciones (id, creada_por) VALUES (${id}, ${admin.email})` }'
      const b = 'async function f(admin) { await sql`UPDATE instituciones SET creada_por = ${admin.displayName} WHERE id = ${id}` }'
      const c = 'async function f(u) { await sql`INSERT INTO instituciones (id, creada_por) VALUES (${id}, ${x}) ON CONFLICT (id) DO UPDATE SET creada_por = ${u.name}` }'
      for (const s of [a, b, c]) expect(auditar({ 'lib/x.ts': s }, fk)).toHaveLength(1)
    })

    it('sigue el parámetro a través de un intermediario y de un objeto', () => {
      const medio = 'export async function intermedio(quien: string) { return crearInstitucionDelPortal(datos, quien) }'
      const ruta = 'await intermedio(sesion.user.email)'
      const fuentes = { 'lib/s.ts': servidor, 'lib/m.ts': medio, 'app/r.ts': ruta }
      expect(auditar(fuentes, fk)).toHaveLength(1)
      const obj = 'export async function g({ creadaPor }: { creadaPor: string }) { await sql`UPDATE instituciones SET creada_por = ${creadaPor}` }\nawait g({ creadaPor: u.correo })'
      expect(auditar({ 'lib/o.ts': obj }, fk)).toHaveLength(1)
    })

    it('un test o un nombre de tabla que no es FK no dispara', () => {
      const s = 'async function f(admin) { await sql`INSERT INTO instituciones (id, nombre) VALUES (${id}, ${admin.displayName})` }'
      expect(auditar({ 'lib/x.ts': s }, fk)).toEqual([])
    })
  })

  it('una migración nueva con FK queda cubierta sin tocar el test', () => {
    const fk = columnasFkAUsuarios([
      'ALTER TABLE cosas\n  ADD COLUMN IF NOT EXISTS aprobada_por TEXT NULL REFERENCES users(id) ON DELETE SET NULL;',
      'CREATE TABLE otras (\n  a TEXT,\n  b TEXT,\n  FOREIGN KEY (b) REFERENCES users(id)\n);',
    ])
    expect(fk.get('cosas')?.has('aprobada_por')).toBe(true)
    expect(fk.get('otras')?.has('b')).toBe(true)
    expect(auditar({ 'lib/x.ts': 'async function f(u) { await sql`UPDATE cosas SET aprobada_por = ${u.email}` }' }, fk)).toHaveLength(1)
  })
})
