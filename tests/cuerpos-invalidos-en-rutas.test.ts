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
 *
 * CK4 · Este archivo recorre las rutas que NO son de `teacher/`; las de `teacher/` las recorre `cuerpos-invalidos-en-rutas-docente.test.ts`
 * (la misma lógica, en `tests/lib/cuerpos-invalidos.ts`). Cada ruta cae en exactamente uno de los dos.
 */
import { describe, expect, it, vi } from 'vitest'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'
import { camposDelCuerpo, conEscritura, esDelDocente, llamar, pareceTecnico, pedido, probarRuta, precargarLoComun, todas } from './lib/cuerpos-invalidos'

vi.mock('@/lib/auth-session', async () => (await import('./lib/cuerpos-invalidos')).simulados.authSession())
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn(), captureServerError: vi.fn() }))
vi.mock('@/lib/ai-guard', async () => (await import('./lib/cuerpos-invalidos')).simulados.aiGuard())
vi.mock('ai', () => ({ generateText: vi.fn(), streamText: vi.fn(), generateObject: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (modelId: string) => ({ modelId }) }))
// CK4 · Los proveedores de IA y Sentry los carga `lib/modelos-ia` al importarse (más de 1 s de transformar y evaluar); con un pedido inválido la ruta no los usa.
vi.mock('@ai-sdk/anthropic', () => ({ createAnthropic: () => (modelId: string) => ({ modelId }) }))
vi.mock('@ai-sdk/gateway', () => ({ createGateway: () => (modelId: string) => ({ modelId }) }))
vi.mock('@sentry/nextjs', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('next/headers', async () => (await import('./lib/cuerpos-invalidos')).simulados.nextHeaders())
vi.mock('@/lib/db', async () => (await import('./lib/cuerpos-invalidos')).simulados.db())

const RAIZ = join(__dirname, '..')
const METODOS = ['POST', 'PUT', 'PATCH', 'DELETE'] as const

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

const estas = conEscritura.filter((r) => !esDelDocente(r))

// EQB5.1 · Con la máquina cargada el global de 15 s no alcanza (imports dinámicos pesados): 60 s explícitos.
const TIEMPO = 60_000

describe('LS480 · rutas que escriben, frente a un pedido inválido', () => {
  it('hay rutas que recorrer', () => expect(conEscritura.length).toBeGreaterThan(80))

  it('lo común que importan las rutas', async () => {
    await precargarLoComun()
  }, TIEMPO)

  it('las que no son de teacher/ siguen siendo más de 30 (el resto lo recorre el archivo del docente)', () => expect(estas.length).toBeGreaterThan(30))

  it.each(estas)('%s', async (ruta) => {
    await probarRuta(ruta)
  }, TIEMPO)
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
