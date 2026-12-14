/**
 * LS301 · Guardia de fuente contra SQL armado con texto.
 *
 * Todo el SQL de la app va por el `sql` de plantilla etiquetada (lib/db.ts): cada `${}` viaja como PARÁMETRO, no como
 * texto, así que un valor del usuario no puede cambiar la consulta. La forma que sí lo permitiría es armar el texto a
 * mano: `sql.unsafe(...)` o `sql.query(\`...${x}...\`)`. Este test lo cierra en `app/` y `lib/` (sin tests):
 *
 *  - `.unsafe(` no puede aparecer.
 *  - `.query(` con interpolación `${}` sólo puede estar en `EXCEPCIONES`, y cada una nombra qué se interpola y por qué
 *    no llega ahí un valor del usuario. La lista SOLO SE ACHICA: una excepción nueva, una expresión nueva en una
 *    existente, o una excepción que ya no hace falta, hacen fallar el test.
 *  - `sql(` sin plantilla (pasar un string directo) y `neon(` fuera de lib/db.ts tampoco.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

/** archivo → las expresiones `${}` permitidas dentro de sus `.query(` y el motivo. */
const EXCEPCIONES: Record<string, { expresiones: string[]; motivo: string }> = {
  'lib/cortas-revisadas-server.ts': {
    expresiones: ['COLUMNAS', 'DE_LA_DOCENTE', 'CONDICION_ESPERA', 'CONDICION_VISIBLE_SIN_ESPERAR', 'TOPE'],
    motivo: 'Fragmentos SQL y un tope numérico, todos constantes del módulo; el id de la docente y de la respuesta van como $1 y $2.',
  },
  'lib/diagnostic-report-server.ts': {
    expresiones: ['WITH_ATTRIBUTABLE', 'UNIT_TALLY_SELECT'],
    motivo: 'La CTE y el SELECT compartidos son constantes del módulo; los valores van como parámetros.',
  },
  'lib/respaldo-server.ts': {
    expresiones: ['tabla', 'POR_PAGINA', 'desde'],
    motivo: '`tabla` sale de TABLAS_CRITICAS (lista fija del código) y se compara con information_schema; POR_PAGINA y `desde` son números del propio bucle.',
  },
}

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\.(ts|tsx)$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** El texto de los argumentos de una llamada, desde el paréntesis de apertura, respetando strings y plantillas. */
function argumentosDe(fuente: string, abre: number): string {
  let profundidad = 0
  for (let i = abre; i < fuente.length; i++) {
    const c = fuente[i]
    if (c === '`') {
      i++
      while (i < fuente.length && fuente[i] !== '`') {
        if (fuente[i] === '\\') i++
        else if (fuente[i] === '$' && fuente[i + 1] === '{') {
          let llaves = 0
          for (; i < fuente.length; i++) {
            if (fuente[i] === '{') llaves++
            else if (fuente[i] === '}' && --llaves === 0) break
          }
        }
        i++
      }
    } else if (c === '"' || c === "'") {
      i++
      while (i < fuente.length && fuente[i] !== c) {
        if (fuente[i] === '\\') i++
        i++
      }
    } else if (c === '(') profundidad++
    else if (c === ')' && --profundidad === 0) return fuente.slice(abre, i + 1)
  }
  return fuente.slice(abre)
}

const ABRE_NEON = /\bneon\s*\(/
const SQL_CON_STRING = /\bsql\s*\(\s*['"`]/

const interpolaciones = (texto: string) => [...texto.matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1].trim())

const FUENTES = [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'lib'))].map((f) => ({
  ruta: relative(RAIZ, f).replace(/\\/g, '/'),
  texto: leerFuente(f),
}))

/** Sin comentarios de línea ni de bloque (para no contar lo que sólo se menciona en la documentación). */
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('LS301 · el SQL no se arma con texto', () => {
  it('no hay `.unsafe(` en app/ ni lib/', () => {
    const halladas = FUENTES.filter((f) => /\.unsafe\s*\(/.test(sinComentarios(f.texto))).map((f) => f.ruta)
    expect(halladas).toEqual([])
  })

  it('no se llama a `sql(` con un string, ni se abre un `neon(` fuera de lib/db.ts', () => {
    const halladas = FUENTES.filter((f) => f.ruta !== 'lib/db.ts').flatMap((f) => {
      const t = sinComentarios(f.texto)
      return [SQL_CON_STRING.test(t) ? `${f.ruta}: sql(string)` : '', ABRE_NEON.test(sinComentarios(t)) ? `${f.ruta}: neon(` : ''].filter(Boolean)
    })
    expect(halladas).toEqual([])
  })

  it('autotest: los detectores de `neon(` y `sql(string)` ven lo que deben y no lo que no', () => {
    const detecta = (re: RegExp, texto: string) => re.test(sinComentarios(texto))
    expect(detecta(ABRE_NEON, "const q = neon(process.env.X!)")).toBe(true)
    expect(detecta(ABRE_NEON, "const q = neon (url)")).toBe(true)
    expect(detecta(ABRE_NEON, "// const q = neon(url)")).toBe(false)
    expect(detecta(ABRE_NEON, "/* neon(url) */ const a = 1")).toBe(false)
    expect(detecta(ABRE_NEON, "const neonColor = 1")).toBe(false)
    expect(detecta(SQL_CON_STRING, "await sql('SELECT 1')")).toBe(true)
    expect(detecta(SQL_CON_STRING, 'await sql(`SELECT ${x}`)')).toBe(true)
    expect(detecta(SQL_CON_STRING, 'await sql`SELECT ${x}`')).toBe(false)
  })

  it('`.query(` con `${}` sólo en las excepciones, con las expresiones que declaran', () => {
    const interpoladas: Record<string, string[]> = {}
    for (const f of FUENTES) {
      const t = sinComentarios(f.texto)
      for (const m of t.matchAll(/\.query\s*\(/g)) {
        const expresiones = interpolaciones(argumentosDe(t, m.index! + m[0].length - 1))
        if (expresiones.length) interpoladas[f.ruta] = [...(interpoladas[f.ruta] ?? []), ...expresiones]
      }
    }
    const nuevas = Object.keys(interpoladas).filter((r) => !(r in EXCEPCIONES))
    expect(nuevas, 'SQL armado con texto fuera de la lista de excepciones: usá parámetros ($1) o el sql de plantilla').toEqual([])

    for (const [ruta, { expresiones }] of Object.entries(EXCEPCIONES)) {
      const usadas = [...new Set(interpoladas[ruta] ?? [])]
      expect(usadas.length, `${ruta} ya no arma SQL con texto: sacala de EXCEPCIONES (la lista sólo se achica)`).toBeGreaterThan(0)
      expect(usadas.filter((e) => !expresiones.includes(e)), `${ruta}: expresión nueva dentro de .query(`).toEqual([])
      expect(expresiones.filter((e) => !usadas.includes(e)), `${ruta}: la excepción declara de más (la lista sólo se achica)`).toEqual([])
    }
  })

  it('toda excepción dice por qué es segura', () => {
    for (const [ruta, { motivo }] of Object.entries(EXCEPCIONES)) expect(motivo.length, ruta).toBeGreaterThan(30)
  })
})
