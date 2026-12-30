/**
 * L67-2 · El contrato entre la pantalla y las rutas de IA: el cuerpo que arma un componente pasa por la ruta real, con la IA
 * simulada, y se mira el pedido que le habría llegado al modelo. No llama a ningún modelo ni toca ninguna base.
 */
import { expect, vi } from 'vitest'

const m = vi.hoisted(() => ({
  pedidos: [] as string[],
  guardias: 0,
  viewer: { id: 'u1', role: 'ALUMNO', isGuest: false, email: 'a@x.test' },
}))

vi.mock('ai', async (original) => {
  const cortar = async (p: { system?: string; prompt?: string; messages?: { content: unknown }[] }) => {
    m.pedidos.push([p.system, p.prompt, ...(p.messages ?? []).map((x) => (typeof x.content === 'string' ? x.content : JSON.stringify(x.content)))].filter(Boolean).join('\n'))
    throw new Error('cortado: solo se mira el pedido')
  }
  return { ...(await original<typeof import('ai')>()), generateObject: cortar, generateText: cortar, streamText: cortar, streamObject: cortar }
})
vi.mock('@/lib/modelos-ia', async (original) => ({ ...(await original<typeof import('@/lib/modelos-ia')>()), modeloPara: () => ({ modelo: { modelId: 'simulado' } }) }))
vi.mock('@/lib/ai-guard', async (original) => ({
  ...(await original<typeof import('@/lib/ai-guard')>()),
  guardAiCall: async () => {
    m.guardias += 1
    return { ok: true, finish: async () => {}, fail: async () => {}, viewer: m.viewer }
  },
}))
vi.mock('@/lib/db', async (original) => ({ ...(await original<typeof import('@/lib/db')>()), sql: async () => [] }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer, getSession: async () => null, getTeacherViewer: async () => null }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', async (original) => ({ ...(await original<typeof import('@/lib/planes-server')>()), bloqueoParaGenerar: async () => null }))
vi.mock('@/lib/autodidacta-server', async (original) => ({ ...(await original<typeof import('@/lib/autodidacta-server')>()), accesoParaGenerar: async () => ({ personal: false }) }))

// La primera vez cada archivo carga la ruta entera (y en jsdom): con la suite cargada pasa de los 15 s de siempre.
vi.setConfig({ testTimeout: 60_000 })

const RUTAS = {
  '/api/generate-quiz': () => import('@/app/api/generate-quiz/route'),
  '/api/quiz/grade-short-answer': () => import('@/app/api/quiz/grade-short-answer/route'),
  '/api/quiz/pista': () => import('@/app/api/quiz/pista/route'),
  '/api/explain-error': () => import('@/app/api/explain-error/route'),
} as const

/** Lo que la ruta le habría mandado al modelo con ese cuerpo (tal como sale de la pantalla: un texto JSON). */
export async function pedidoAlModelo(ruta: keyof typeof RUTAS, cuerpo: string): Promise<string> {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  m.pedidos.length = 0
  const { POST } = await RUTAS[ruta]()
  // Algunas rutas dejan subir el error de la IA simulada: acá solo importa lo que ya se anotó.
  const contesto = await POST(new Request(`http://x.test${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo }))
    .then(async (r) => `${r.status} ${await r.text()}`)
    .catch((e: unknown) => String(e))
  expect(m.pedidos.length, `la ruta contestó ${contesto.slice(0, 200)} sin llegar al modelo`).toBeGreaterThan(0)
  if (process.env.VER_PEDIDO) process.stdout.write(`\n=====PEDIDO ${ruta}\n${m.pedidos[0]}\n=====FIN\n`)
  return m.pedidos[0]
}

/** L68-1 · Qué hace la ruta con un pedido: el estado, cuántas veces abrió el guard y cuántas llamó al modelo. */
export async function mandar(ruta: keyof typeof RUTAS, cuerpo: unknown) {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  m.pedidos.length = 0
  m.guardias = 0
  const { POST } = await RUTAS[ruta]()
  const status = await POST(new Request(`http://x.test${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }))
    .then((r) => r.status)
    .catch(() => 500)
  return { status, guardias: m.guardias, llamadas: m.pedidos.length }
}

/** Cada dato de la pantalla llega al modelo, y ningún hueco quedó sin llenar. */
export function esperarEnElPedido(pedido: string, ...datos: string[]) {
  for (const dato of datos) expect(pedido).toContain(dato)
  expect(pedido).not.toMatch(/\bundefined\b|\[object Object\]|\bNaN\b|: ""/)
}

/** El cuerpo del primer `fetch` a esa ruta. */
export function cuerpoMandado(fetchSimulado: { mock: { calls: unknown[][] } }, ruta: string): string {
  const llamada = fetchSimulado.mock.calls.find((c) => c[0] === ruta)
  expect(llamada, `la pantalla no llamó a ${ruta}`).toBeTruthy()
  return (llamada![1] as RequestInit).body as string
}
