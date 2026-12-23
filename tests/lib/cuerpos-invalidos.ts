/**
 * LS480 · Lo común de las guardias de cuerpos inválidos en las rutas de la API (`tests/cuerpos-invalidos-en-rutas.test.ts` y
 * `tests/cuerpos-invalidos-en-rutas-docente.test.ts`). CK4 · Se partió en dos archivos por prefijo de ruta (`teacher/` y el resto) para que
 * cada uno pague solo la transformación de las rutas que importa; la lógica es la misma y está acá, una sola vez.
 *
 * Los `vi.mock` (sesión, IA, base, `next/headers`) tienen que estar en cada archivo de test, porque vitest los eleva a su cabecera.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { expect, vi } from 'vitest'
import { leerFuente } from './fuente'

export const usuario = { id: 'u1', email: 'u@ejemplo.test', role: 'DOCENTE', isGuest: false, displayName: 'U', name: 'U', image: null }

// La base simulada anota los valores que le llegan: un id mal formado no puede llegar a una consulta (una base real lo rechazaría con un 500).
export const base = { valores: [] as unknown[] }

const RAIZ = join(__dirname, '..', '..')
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

export const pedido = (metodo: string, cuerpo: string | undefined, tipo = 'application/json') =>
  new Request('http://localhost/api/x?t=x&id=abc', { method: metodo, body: metodo === 'DELETE' && cuerpo === undefined ? undefined : cuerpo, headers: { 'content-type': tipo } })

/** Algo que se ve técnico: una traza, el nombre de un error de JavaScript o de la base. */
export const pareceTecnico = (texto: string) =>
  /\n\s+at\s|TypeError|ReferenceError|SyntaxError|Unexpected token|is not valid JSON|Cannot read prop|undefined \(reading|neon|postgres|ECONN|ENOENT|node_modules|\.tsx?:\d+/i.test(texto)

/** Todas las rutas de la API salvo la de NextAuth, y las que escriben. */
export const todas = rutas(join(RAIZ, 'app', 'api')).map((p) => relative(RAIZ, p).replace(/\\/g, '/')).filter((r) => r !== 'app/api/auth/[...nextauth]/route.ts')
export const conEscritura = todas.filter((r) => /export (?:async function|const) (?:POST|PUT|PATCH|DELETE)\b/.test(leerFuente(join(RAIZ, r))))

/** CK4 · El reparto entre los dos archivos: las rutas del docente en uno, el resto en el otro. Cada ruta cae en exactamente uno. */
export const PREFIJO_DEL_DOCENTE = 'app/api/teacher/'
export const esDelDocente = (ruta: string) => ruta.startsWith(PREFIJO_DEL_DOCENTE)

/** Rutas que no leen un cuerpo propio (reciben un formulario del proveedor o un webhook firmado): se prueban solo con ids. */
const SIN_CUERPO_PROPIO: Record<string, string> = {}

export async function llamar(ruta: string, metodo: string, req: Request, params: Record<string, string>) {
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

/** Un método de una ruta frente a todos los pedidos inválidos (lo que hacía el cuerpo del `it.each`). */
export async function probarRuta(ruta: string) {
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
}

/** Los mocks comunes (sesión, avisos de error, IA, `next/headers`, base): los dos archivos de test los piden desde su `vi.mock`. */
export const simulados = {
  /** Solo lo que las rutas importan de `ai-guard` (`guardAiCall`, `cerrarComoFallida`): no se carga el módulo real ni lo que arrastra. Si una ruta pidiera otra cosa, vitest falla fuerte. */
  aiGuard: () => ({
    guardAiCall: async () => ({ ok: false, response: Response.json({ error: 'tope' }, { status: 429 }) }),
    cerrarComoFallida: vi.fn(),
  }),
  authSession: () => ({
    getViewer: async () => usuario,
    getTeacherViewer: async () => usuario,
    getAdminViewer: async () => usuario,
    getUserId: async () => 'u1',
    getSession: async () => ({ user: usuario }),
  }),
  nextHeaders: () => {
    const jar = { get: () => undefined, getAll: () => [], has: () => false, set: () => {}, delete: () => {} }
    return { cookies: async () => jar, headers: async () => new Headers() }
  },
  db: () => {
    const anotar = (v: unknown[]) => base.valores.push(...v)
    const sql = Object.assign((_: unknown, ...v: unknown[]) => { anotar(v); return Promise.resolve([]) }, {
      query: async (_: unknown, v?: unknown[]) => { anotar(v ?? []); return [] },
      transaction: async () => [],
    })
    return { sql }
  },
}

/**
 * Lo que casi todas las rutas importan (textos, `next/server`, la protección de la IA, los modelos): se paga acá, en un test propio, y no
 * en el de la primera ruta que toque el archivo, que era el que se pasaba de los 15 s con la máquina cargada.
 */
export async function precargarLoComun() {
  await Promise.all([import('next/server'), import('zod'), import('@/lib/textos'), import('@/lib/cuerpo-json'), import('@/lib/id-valido')])
  await Promise.all([import('@/lib/ai-guard'), import('@/lib/modelos-ia')])
}
