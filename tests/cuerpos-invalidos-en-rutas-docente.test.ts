/**
 * LS480 · CK4 · La mitad de `tests/cuerpos-invalidos-en-rutas.test.ts` que recorre las rutas de `app/api/teacher/`: la misma lógica
 * (`tests/lib/cuerpos-invalidos.ts`), con los mismos mocks, en su propio archivo para que los dos corran en paralelo y cada uno pague
 * solo la transformación de lo que sus rutas importan. Cada ruta que escribe cae en exactamente uno de los dos archivos.
 */
import { describe, expect, it, vi } from 'vitest'
import { conEscritura, esDelDocente, probarRuta, precargarLoComun } from './lib/cuerpos-invalidos'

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

const docente = conEscritura.filter(esDelDocente)

// EQB5.1 · Con la máquina cargada el global de 15 s no alcanza (imports dinámicos pesados): 60 s explícitos.
const TIEMPO = 60_000

describe('LS480 · rutas de teacher/ que escriben, frente a un pedido inválido', () => {
  it('hay rutas de teacher/ que recorrer', () => expect(docente.length).toBeGreaterThan(30))

  it('lo común que importan las rutas', async () => {
    await precargarLoComun()
  }, TIEMPO)

  it.each(docente)('%s', async (ruta) => {
    await probarRuta(ruta)
  }, TIEMPO)
})
