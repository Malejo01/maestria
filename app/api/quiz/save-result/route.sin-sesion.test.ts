import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
import { ColaDeGuardado, claveDePendiente, enviarPendiente, leerPendiente } from '@/lib/guardado-pendiente'
import { ERRORES_API } from '@/lib/textos'

/**
 * EQD4.3 · La sesión venció con un resultado sin mandar: las dos puntas juntas. La respuesta REAL de la ruta pasa por
 * `enviarPendiente` y por la cola: el pendiente queda en el dispositivo y sale al volver a entrar.
 */
let quien: { id: string; role: 'ALUMNO'; isGuest: boolean; displayName: string; email: null } | null = null
const ejecutadas: string[] = []
const unido = false
vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray) => {
      const texto = strings.join('?').replace(/\s+/g, ' ').trim()
      return {
        consulta: { texto, valores: [] },
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          ejecutadas.push(texto)
          return Promise.resolve(texto.includes('nextval') ? [{ id: 9 }] : texto.startsWith('SELECT id FROM users WHERE id') ? [{ id: 'u' }] : unido && texto.includes('claimed_by_user_id = ?') ? [{ uno: 1 }] : []).then(ok, mal)
        },
      }
    },
    { transaction: vi.fn(async (c: { consulta: { texto: string } }[]) => (c.forEach((x) => ejecutadas.push(x.consulta.texto)), [])) },
  )
  return { sql }
})
vi.mock('@/lib/mail-practico-server', () => ({ avisarQuePractico: vi.fn(async () => null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn(async () => quien),
}))


const cuerpo = {
  subject: 'Matemática',
  mode: 'practico',
  topics: [{ id: 't1', name: 'Inecuaciones' }],
  totalQuestions: 1,
  correctAnswers: 1,
  ungradedAnswers: 0,
  score: 10,
  answers: [{ type: 'true_false', questionId: 'q1', questionText: 'x', isCorrect: true, selectedAnswer: true, correctAnswer: true, topic: 't1', topicName: 'Inecuaciones', explanation: '' }],
}
const pedido = (extra: Record<string, unknown>) =>
  new Request('http://localhost/api/quiz/save-result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cuerpo, ...extra }) })

const entra = (id: string) => (quien = { id, role: 'ALUMNO', isGuest: id.startsWith('guest_'), displayName: id, email: null })
const porLaRuta = (async (url: string, init: RequestInit) => POST(new Request(`http://localhost${url}`, init))) as unknown as typeof fetch
const pendiente = (duenio: string) => ({ clientAttemptId: 'intento-1', cuerpo: { ...cuerpo, clientAttemptId: 'intento-1', duenio }, creadoEl: new Date().toISOString() })
const almacenFalso = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size } }
}
const cola = (almacen: ReturnType<typeof almacenFalso>, id: string) =>
  new ColaDeGuardado(id, { almacen, fetch: porLaRuta, setTimeout: () => 0, clearTimeout: () => {}, ahora: () => new Date() })

beforeEach(() => {
  ejecutadas.length = 0
  quien = null
})

describe('EQD4.3 · sin sesión', () => {
  it.each(['ana', 'guest_0a1b'])('con el `duenio` de %s: «sesión vencida», sin consultar nada', async (duenio) => {
    expect(await enviarPendiente(porLaRuta, pendiente(duenio))).toEqual({ tipo: 'sesion-vencida' })
    expect(ejecutadas).toEqual([])
  })

  it.each([['sin `duenio`', {}], ['con un `duenio` que no es texto', { duenio: 7 }]])('%s: como siempre, 401', async (_n, extra) => {
    const res = await POST(pedido(extra))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: ERRORES_API.necesitasEntrar })
  })

  it('un cuerpo ilegible sin sesión sigue siendo 401', async () => {
    const res = await POST(new Request('http://localhost/api/quiz/save-result', { method: 'POST', body: '{' }))
    expect(res.status).toBe(401)
  })

  it.each(['ana', 'guest_0a1b'])('el pendiente de %s se conserva y sale al volver a entrar; con otra persona, no', async (duenio) => {
    const almacen = almacenFalso()
    const clave = claveDePendiente(duenio, 'intento-1')
    const primera = cola(almacen, duenio)
    primera.encolar('intento-1', cuerpo)
    await vi.waitFor(() => expect(primera.estado('intento-1')?.tipo).toBe('sesion-vencida'))
    expect(leerPendiente(almacen.getItem(clave))?.sinSesion).toBe(true)

    entra('bruno')
    expect((await enviarPendiente(porLaRuta, leerPendiente(almacen.getItem(clave))!)).tipo).toBe('de-otra-cuenta')

    entra(duenio)
    const segunda = cola(almacen, duenio)
    segunda.reintentarTodos()
    await vi.waitFor(() => expect(segunda.estado('intento-1')?.tipo).toBe('guardado'))
    expect(almacen.getItem(clave)).toBeNull()
  })
})
