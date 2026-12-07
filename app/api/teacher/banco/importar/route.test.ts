import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BB2. Sólo el docente dueño; la vista previa no escribe; confirmar guarda las nuevas y salta las repetidas; sin la 061, 503. */
const { getTeacherViewer, consultas, estado } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  consultas: [] as string[],
  estado: { conLa061: true, yaEstan: [] as string[] },
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?').replace(/\s+/g, ' ')
    consultas.push(texto)
    if (texto.includes("to_regclass('banco_guardadas')")) return Promise.resolve([{ tabla: estado.conLa061 ? 'banco_guardadas' : null }])
    if (texto.includes('huella = ANY')) return Promise.resolve(estado.yaEstan.map((huella) => ({ huella })))
    if (texto.includes('SELECT id FROM banco_guardadas')) return Promise.resolve([])
    if (texto.includes('COUNT(*)')) return Promise.resolve([{ n: 0 }])
    if (texto.includes('INSERT INTO banco_guardadas')) return Promise.resolve([{ id: 1, nueva: true }])
    return Promise.resolve([])
  },
}))

import { POST } from './route'
import { olvidarLa061 } from '@/lib/banco-guardadas-server'
import { huellaDePregunta } from '@/lib/banco-huella'

const buena = { type: 'multiple_choice', question: '¿Cuál es par?', options: ['3', '8'], correctAnswer: 1, explanation: 'x' }
const otra = { type: 'true_false', question: '2 + 2 es 4.', correctAnswer: true, explanation: 'x' }
const item = (numero: number, pregunta: unknown) => ({ numero, nombre: `P${numero}`, tipo: 'Opción múltiple', pregunta })
const post = (cuerpo: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }))

beforeEach(() => {
  consultas.length = 0
  olvidarLa061()
  estado.conLa061 = true
  estado.yaEstan = []
  getTeacherViewer.mockResolvedValue({ id: 'irina' })
})

describe('POST /api/teacher/banco/importar', () => {
  it('sin docente, 401', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await post({ preguntas: [], confirmar: false })).status).toBe(401)
  })

  it('un pedido mal armado, 400', async () => {
    expect((await post({ preguntas: 'no' })).status).toBe(400)
  })

  it('válvula: sin la 061, 503 y no escribe', async () => {
    estado.conLa061 = false
    expect((await post({ preguntas: [item(1, buena)], confirmar: true })).status).toBe(503)
    expect(consultas.some((c) => c.includes('INSERT'))).toBe(false)
  })

  it('la vista previa clasifica por pregunta y no escribe', async () => {
    estado.yaEstan = [huellaDePregunta(buena)]
    const r = await (await post({ preguntas: [item(1, buena), item(2, otra), item(3, { type: 'multiple_choice', question: '' })], confirmar: false })).json()
    expect(r.items.map((i: { estado: string }) => i.estado)).toEqual(['repetida', 'nueva', 'invalida'])
    expect(r.guardadas).toBe(0)
    expect(consultas.some((c) => c.includes('INSERT'))).toBe(false)
  })

  it('confirmar guarda sólo las nuevas', async () => {
    estado.yaEstan = [huellaDePregunta(buena)]
    const r = await (await post({ preguntas: [item(1, buena), item(2, otra)], confirmar: true })).json()
    expect(r.guardadas).toBe(1)
    expect(consultas.filter((c) => c.includes('INSERT INTO banco_guardadas'))).toHaveLength(1)
  })
})
