/**
 * LS480 · Todas las rutas de la API que escriben (POST, PUT, PATCH, DELETE) frente a un pedido inválido: nunca un 500 y nunca
 * un texto técnico en la respuesta. Se recorre `app/api/**\/route.ts` (no hay una lista que mantener) con la sesión, la base,
 * la IA y los avisos de error simulados, y se manda, a cada método:
 *  - un cuerpo que no es JSON (roto, vacío, un texto suelto);
 *  - JSON que no es un objeto (null, un arreglo, un número, un texto);
 *  - un objeto con cada campo que la ruta lee, con el tipo equivocado (un número, un objeto, un arreglo, un booleano);
 *  - un id de la URL que no es un número positivo (`abc`, `-1`, `0`, `1.5`, uno enorme).
 * Lo esperado es una respuesta por debajo de 500 (400 casi siempre; 401/403/404/429 también son respuestas controladas).
 * `tests/cuerpo-json-en-rutas.test.ts` exige además que ninguna ruta lea el cuerpo a secas.
 */
import { describe, expect, it, vi } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { leerFuente } from './lib/fuente'

const usuario = { id: 'u1', email: 'u@ejemplo.test', role: 'DOCENTE', isGuest: false, displayName: 'U', name: 'U', image: null }
vi.mock('@/lib/auth-session', () => ({
  getViewer: async () => usuario,
  getTeacherViewer: async () => usuario,
  getAdminViewer: async () => usuario,
  getUserId: async () => 'u1',
  getSession: async () => ({ user: usuario }),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn(), captureServerError: vi.fn() }))
vi.mock('@/lib/ai-guard', async (orig) => {
  const real = await orig<typeof import('@/lib/ai-guard')>()
  return { ...real, guardAiCall: async () => ({ ok: false, response: Response.json({ error: 'tope' }, { status: 429 }) }), cerrarComoFallida: vi.fn() }
})
vi.mock('ai', () => ({ generateText: vi.fn(), streamText: vi.fn(), generateObject: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (modelId: string) => ({ modelId }) }))
vi.mock('next/headers', () => {
  const jar = { get: () => undefined, getAll: () => [], has: () => false, set: () => {}, delete: () => {} }
  return { cookies: async () => jar, headers: async () => new Headers() }
})
// La base simulada anota los valores que le llegan: un id mal formado no puede llegar a una consulta (una base real lo rechazaría con un 500).
const base = vi.hoisted(() => ({ valores: [] as unknown[] }))
vi.mock('@/lib/db', () => {
  const anotar = (v: unknown[]) => base.valores.push(...v)
  const sql = Object.assign((_: unknown, ...v: unknown[]) => { anotar(v); return Promise.resolve([]) }, {
    query: async (_: unknown, v?: unknown[]) => { anotar(v ?? []); return [] },
    transaction: async () => [],
  })
  return { sql }
})

const RAIZ = join(__dirname, '..')
const METODOS = ['POST', 'PUT', 'PATCH', 'DELETE'] as const

function rutas(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return rutas(p)
    return n === 'route.ts' ? [p] : []
  })
}

/** Los campos que la ruta lee del cuerpo: `body.x`, `body?.x`, `cuerpo.x`, `{ a, b } = body`. */
export function camposDelCuerpo(fuente: string): string[] {
  const campos = new Set<string>()
  for (const m of fuente.matchAll(/\b(?:body|cuerpo|data|payload|json|input)\??\.([a-zA-Z_]\w*)/g)) campos.add(m[1])
  for (const m of fuente.matchAll(/(?:const|let)\s*\{([^}]+)\}\s*=\s*(?:await\s+)?(?:body|cuerpo|data|payload|json|input)\b/g)) {
    for (const parte of m[1].split(',')) {
      const nombre = parte.split(':')[0].split('=')[0].trim().replace(/^\.\.\./, '')
      if (/^[a-zA-Z_]\w*$/.test(nombre)) campos.add(nombre)
    }
  }
  return [...campos]
}

// 1.5 y 99999999999: números que no son un entero de la base (int4) en un campo que la ruta usa como número o como id.
const TIPOS_EQUIVOCADOS: unknown[] = [12345, { a: 1 }, ['x'], true, -1, '', 1.5, 99999999999]

const CUERPOS_NO_OBJETO = ['{', '', 'null', '[]', '5', '"texto"', 'true', '[1,2]', '{"a":']
const IDS_MALOS = ['abc', '-1', '0', '1.5', '99999999999999999999', '%00']

const pedido = (metodo: string, cuerpo: string | undefined, tipo = 'application/json') =>
  new Request('http://localhost/api/x?t=x&id=abc', { method: metodo, body: metodo === 'DELETE' && cuerpo === undefined ? undefined : cuerpo, headers: { 'content-type': tipo } })

/** Algo que se ve técnico: una traza, el nombre de un error de JavaScript o de la base. */
export const pareceTecnico = (texto: string) =>
  /\n\s+at\s|TypeError|ReferenceError|SyntaxError|Unexpected token|is not valid JSON|Cannot read prop|undefined \(reading|neon|postgres|ECONN|ENOENT|node_modules|\.tsx?:\d+/i.test(texto)

describe('el detector de texto técnico', () => {
  it('distingue una traza de un mensaje amable', () => {
    expect(pareceTecnico('Unexpected token } in JSON at position 3')).toBe(true)
    expect(pareceTecnico('TypeError: x is not a function')).toBe(true)
    expect(pareceTecnico('No pudimos leer el pedido. Probá de nuevo.')).toBe(false)
  })
  it('encuentra los campos que lee una ruta', () => {
    expect(camposDelCuerpo('const t = body?.titulo; const { a, b: c = 1, ...resto } = body')).toEqual(['titulo', 'a', 'b', 'resto'])
  })
})

const todas = rutas(join(RAIZ, 'app', 'api')).map((p) => relative(RAIZ, p).replace(/\\/g, '/')).filter((r) => r !== 'app/api/auth/[...nextauth]/route.ts')
const conEscritura = todas.filter((r) => /export (?:async function|const) (?:POST|PUT|PATCH|DELETE)\b/.test(leerFuente(join(RAIZ, r))))

/** Rutas que no leen un cuerpo propio (reciben un formulario del proveedor o un webhook firmado): se prueban solo con ids. */
const SIN_CUERPO_PROPIO: Record<string, string> = {}


async function llamar(ruta: string, metodo: string, req: Request, params: Record<string, string>) {
  const modulo = (await import(/* @vite-ignore */ `@/${ruta.replace(/\.ts$/, '')}`)) as Record<string, (r: Request, c: unknown) => Promise<Response>>
  return modulo[metodo](req, { params: Promise.resolve(params) })
}

/** Los ids numéricos de la URL: los de texto (`userId`, `clave`) son opacos y los valida la base. */
const ID_NUMERICO = /^(?:id|assignmentId|memberId|repartoId|answerId|quizId)$/
const IDS_QUE_SE_PUEDEN_PASAR = new Set(['1'])
const esIdMalo = (v: unknown) => typeof v === 'number' ? !Number.isInteger(v) || v <= 0 || v > 2_147_483_647 : typeof v === 'string' && IDS_MALOS.includes(v)

async function controlar(ruta: string, metodo: string, req: Request, params: Record<string, string>, que: string) {
  base.valores.length = 0
  let res: Response
  try {
    res = await llamar(ruta, metodo, req, params)
  } catch (error) {
    throw new Error(`${metodo} ${ruta} (${que}) tiró: ${error instanceof Error ? error.message : String(error)}`)
  }
  const texto = await res.clone().text()
  const idMalo = Object.entries(params).find(([n, v]) => ID_NUMERICO.test(n) && !IDS_QUE_SE_PUEDEN_PASAR.has(v))
  if (idMalo) {
    const llego = base.valores.filter((v) => esIdMalo(v) || (typeof v === 'string' && v === idMalo[1]))
    expect(llego, `${metodo} ${ruta} (${que}) dejó pasar un id malo a la base`).toEqual([])
  }
  // 503 = la válvula de una migración que no corrió (la base simulada no tiene las tablas): respuesta pensada, con texto amable.
  if (res.status !== 503) expect(res.status, `${metodo} ${ruta} (${que}) → ${res.status} ${texto.slice(0, 120)}`).toBeLessThan(500)
  expect(pareceTecnico(texto), `${metodo} ${ruta} (${que}) muestra un texto técnico: ${texto.slice(0, 160)}`).toBe(false)
}

describe('LS480 · rutas que escriben, frente a un pedido inválido', () => {
  it('hay rutas que recorrer', () => expect(conEscritura.length).toBeGreaterThan(80))

  it.each(conEscritura)('%s', async (ruta) => {
    const fuente = leerFuente(join(RAIZ, ruta))
    const metodos = METODOS.filter((m) => new RegExp(`export (?:async function|const) ${m}\\b`).test(fuente))
    const nombresDeParametros = [...ruta.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1])
    const buenos = Object.fromEntries(nombresDeParametros.map((n) => [n, '1']))
    const campos = camposDelCuerpo(fuente)
    for (const metodo of metodos) {
      if (!(ruta in SIN_CUERPO_PROPIO)) {
        for (const cuerpo of CUERPOS_NO_OBJETO) await controlar(ruta, metodo, pedido(metodo, cuerpo === '' ? undefined : cuerpo), buenos, `cuerpo ${JSON.stringify(cuerpo)}`)
        await controlar(ruta, metodo, pedido(metodo, 'x=1', 'application/x-www-form-urlencoded'), buenos, 'formulario')
        for (const tipo of TIPOS_EQUIVOCADOS) {
          const objeto = Object.fromEntries(campos.map((c) => [c, tipo]))
          await controlar(ruta, metodo, pedido(metodo, JSON.stringify(objeto)), buenos, `todos los campos = ${JSON.stringify(tipo)}`)
          // LS487 · Un número que no es entero (1.5) o que no entra en un int4 no puede llegar a la base: la ruta lo corta o lo ignora.
          // (La regresión de save-result de LS480b era un 200 que guardaba el intento como práctica suelta: no es un 500, solo esto la ve.)
          if (tipo === 1.5 || tipo === 99999999999) {
            const llegaron = base.valores.filter((v) => v === tipo || v === String(tipo))
            expect(llegaron, `${metodo} ${ruta}: el campo numérico ${tipo} llegó a la base`).toEqual([])
          }
        }
      }
      for (const nombre of nombresDeParametros) {
        for (const malo of IDS_MALOS) await controlar(ruta, metodo, pedido(metodo, '{}'), { ...buenos, [nombre]: malo }, `${nombre} = ${malo}`)
      }
    }
  })
})

describe('LS480 · el recorrido de verdad llegó a las rutas', () => {
  // LS487 · Calcula lo suyo (no depende de que otros tests hayan llenado `estados`): corre con -t y con orden aleatorio.
  it('la mayoría de los pedidos inválidos termina en un 400', async () => {
    const muestra = conEscritura.slice(0, 40)
    const propios = new Map<number, number>()
    for (const ruta of muestra) {
      const fuente = leerFuente(join(RAIZ, ruta))
      const buenos = Object.fromEntries([...ruta.matchAll(/\[([^\]]+)\]/g)].map((m) => [m[1], '1']))
      for (const metodo of METODOS.filter((m) => new RegExp(`export (?:async function|const) ${m}\\b`).test(fuente))) {
        const res = await llamar(ruta, metodo, pedido(metodo, '{'), buenos)
        propios.set(res.status, (propios.get(res.status) ?? 0) + 1)
      }
    }
    const total = [...propios.values()].reduce((a, b) => a + b, 0)
    expect(total).toBeGreaterThan(30)
    expect((propios.get(400) ?? 0) / total).toBeGreaterThan(0.4)
  })
})

describe('LS480 · los ids de las rutas se validan con `esIdDeLaBase`', () => {
  it('ninguna ruta acepta un id con `Number.isFinite(x) && x > 0` (deja pasar 1.5 y los que no entran en un int4)', () => {
    const malas = todas.flatMap((r) =>
      leerFuente(join(RAIZ, r)).split('\n').flatMap((linea, i) =>
        /Number\.(?:isFinite|isInteger)\((\w*[iI]d|parsed)\)\s*(?:\|\||&&)\s*\1\s*(?:<=|>)\s*0/.test(linea) ? [`${r}:${i + 1}`] : [],
      ),
    )
    expect(malas).toEqual([])
  })
})
