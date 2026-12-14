import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * LS283 · Red de seguridad general de la API: cada handler exportado (GET, POST, PUT, PATCH, DELETE) de `app/api/**\/route.ts` pide la
 * sesión, directamente o a través de una función de su mismo archivo, con un helper de sesión del repo. Si no lo hace, tiene que estar
 * en `PUBLICAS` con el motivo. Y ninguna ruta llama a `auth()` de NextAuth: la regla de CLAUDE.md es `getViewer()` / `getTeacherViewer()`
 * (que unifican la sesión real y la de invitado); la sesión real de la cuenta, sin invitados, sale de `getSession()` o `getUserId()`.
 *
 * Qué NO prueba: que el resultado de la sesión se use bien (eso lo miran `tests/permisos/`). Solo que alguien la pidió.
 */
const RAIZ = join(__dirname, '..')

/** Los helpers que cuentan como «pidió la sesión». Los de abajo de la primera fila llaman a los de arriba (se comprueba más abajo). */
const BASE = ['getViewer', 'getTeacherViewer', 'getAdminViewer', 'getSession', 'getUserId']
const DERIVADOS: Record<string, string> = {
  pagadorDelPedido: 'lib/pagador-del-pedido.ts',
  leerDocente: 'lib/docente-de-quizzes.ts',
  guardAiCall: 'lib/ai-guard.ts',
}
const SESION = new Set([...BASE, ...Object.keys(DERIVADOS)])
const METODOS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Handlers públicos a propósito: `archivo METODO` → por qué no piden sesión y qué los protege. Solo se achica: si una ruta pasa a
 * pedir sesión, el test falla hasta sacarla de acá. Una ruta nueva sin sesión no entra a esta lista sin que alguien lo decida.
 */
const PUBLICAS: Record<string, string> = {
  'app/api/avisos-mail/baja/route.ts POST': 'la baja de los mails, sin login: la autoriza el token firmado de la URL',
  'app/api/classrooms/join/route.ts GET': 'vista previa del grupo para quien tiene el código (anónima a propósito, antes de pedir el nombre)',
  'app/api/cron/aviso-semanal/route.ts GET': 'cron de Vercel: lo protege CRON_SECRET',
  'app/api/cron/mails-docente/route.ts GET': 'cron de Vercel: lo protege CRON_SECRET',
  'app/api/cron/respaldo/route.ts GET': 'cron de Vercel: lo protege CRON_SECRET',
  'app/api/curriculum/careers/route.ts GET': 'currículo público (carreras): datos que ve cualquiera en el selector',
  'app/api/curriculum/grades/route.ts GET': 'currículo público (grados)',
  'app/api/curriculum/subjects/route.ts GET': 'currículo público (materias)',
  'app/api/curriculum/topics/route.ts GET': 'currículo público (temas)',
  'app/api/ingreso/codigo/route.ts POST': 'pedir el código de ingreso por mail: es el paso previo a tener sesión (con tope por hora y por IP)',
  'app/api/pagos/mercadopago/route.ts POST': 'webhook de MercadoPago: lo protege la firma `x-signature`',
  'app/api/teacher/programs/cleanup-temp/route.ts POST': 'limpieza programada: la protege CRON_SECRET (Bearer)',
}

function rutas(dir: string): string[] {
  const salida: string[] = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) salida.push(...rutas(ruta))
    else if (e.name === 'route.ts') salida.push(relative(RAIZ, ruta).replace(/\\/g, '/'))
  }
  return salida
}

interface Analisis {
  /** `METODO` de cada handler exportado que no pide la sesión (ni directa ni por una función de su archivo). */
  sinSesion: string[]
  /** Líneas con una llamada directa a `auth()`. */
  authDirecto: number[]
}

/** Puro, para probarlo con fuentes sintéticas. */
export function analizar(archivo: string, fuente: string): Analisis {
  const sf = ts.createSourceFile(archivo, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const locales = new Map<string, ts.Node>()
  const handlers: { metodo: string; nodo: ts.Node | null }[] = []
  const exportado = (n: ts.Node) => ts.canHaveModifiers(n) && !!ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  sf.forEachChild((n) => {
    if (ts.isFunctionDeclaration(n) && n.name) {
      locales.set(n.name.text, n)
      if (exportado(n) && METODOS.has(n.name.text)) handlers.push({ metodo: n.name.text, nodo: n })
    } else if (ts.isVariableStatement(n)) {
      for (const d of n.declarationList.declarations) {
        if (!ts.isIdentifier(d.name) || !d.initializer) continue
        locales.set(d.name.text, d.initializer)
        if (exportado(n) && METODOS.has(d.name.text)) handlers.push({ metodo: d.name.text, nodo: d.initializer })
      }
    } else if (ts.isExportDeclaration(n) && n.exportClause && ts.isNamedExports(n.exportClause)) {
      // `export { POST } from '...'`: no se ve qué hace; hay que listarlo como pública o resolverlo.
      for (const e of n.exportClause.elements) if (METODOS.has(e.name.text)) handlers.push({ metodo: e.name.text, nodo: null })
    }
  })

  const pideSesion = (raiz: ts.Node): boolean => {
    const vistas = new Set<string>()
    let ok = false
    const visitar = (n: ts.Node) => {
      if (ok) return
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
        const nombre = n.expression.text
        if (SESION.has(nombre)) {
          ok = true
          return
        }
        const local = locales.get(nombre)
        if (local && !vistas.has(nombre)) {
          vistas.add(nombre)
          visitar(local)
        }
      }
      ts.forEachChild(n, visitar)
    }
    visitar(raiz)
    return ok
  }

  const authDirecto: number[] = []
  const buscarAuth = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'auth') {
      authDirecto.push(sf.getLineAndCharacterOfPosition(n.getStart()).line + 1)
    }
    ts.forEachChild(n, buscarAuth)
  }
  buscarAuth(sf)

  return { sinSesion: handlers.filter((h) => !h.nodo || !pideSesion(h.nodo)).map((h) => h.metodo), authDirecto }
}

describe('cada handler de la API pide la sesión (o es público a propósito)', () => {
  const todas = rutas(join(RAIZ, 'app', 'api'))
  const analisis = todas.map((f) => ({ f, ...analizar(f, leerFuente(f)) }))
  const sinSesion = analisis.flatMap((a) => a.sinSesion.map((m) => `${a.f} ${m}`))

  it('hay rutas que mirar (si no, la guardia está ciega)', () => {
    expect(todas.length).toBeGreaterThan(100)
  })

  it('ningún handler sin sesión fuera de la lista de públicas', () => {
    expect(sinSesion.filter((h) => !(h in PUBLICAS))).toEqual([])
  })

  it('la lista de públicas no tiene entradas viejas (si una ruta ya pide sesión, sale de la lista)', () => {
    expect(Object.keys(PUBLICAS).filter((h) => !sinSesion.includes(h))).toEqual([])
  })

  it('ninguna ruta llama a `auth()` directo: usan getViewer / getTeacherViewer / getSession', () => {
    expect(analisis.filter((a) => a.authDirecto.length > 0).map((a) => `${a.f}:${a.authDirecto.join(',')}`)).toEqual([])
  })

  it('los helpers derivados llaman de verdad a uno de base', () => {
    for (const [helper, archivo] of Object.entries(DERIVADOS)) {
      const fuente = leerFuente(archivo)
      expect(BASE.some((b) => new RegExp(`\\b${b}\\(`).test(fuente)), `${helper} (${archivo})`).toBe(true)
    }
  })
})

describe('el detector', () => {
  it('marca un handler que no pide sesión y deja pasar el que sí', () => {
    const r = analizar('x/route.ts', `export async function GET() { return 1 }\nexport async function POST() { const v = await getViewer(); return v }`)
    expect(r.sinSesion).toEqual(['GET'])
  })

  it('sigue las llamadas a funciones del mismo archivo y a helpers derivados', () => {
    const r = analizar('x/route.ts', `async function quien() { return getTeacherViewer() }\nexport async function GET() { return quien() }\nexport async function PATCH() { return leerDocente() }`)
    expect(r.sinSesion).toEqual([])
  })

  it('no se deja engañar por una función local que no pide sesión, ni por un export sin cuerpo visible', () => {
    const r = analizar('x/route.ts', `async function datos() { return 1 }\nexport const DELETE = async () => datos()\nexport { PUT } from './otra'`)
    expect(r.sinSesion.sort()).toEqual(['DELETE', 'PUT'])
  })

  it('encuentra un auth() directo con su línea, y no confunde getUserId', () => {
    const r = analizar('x/route.ts', `import { auth } from '@/auth'\nexport async function POST() {\n  const s = await auth()\n  return s\n}\nexport async function GET() { return getUserId() }`)
    expect(r.authDirecto).toEqual([3])
    expect(r.sinSesion).toEqual(['POST'])
  })
})
