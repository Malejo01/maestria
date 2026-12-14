import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BB2. Sólo el docente dueño; la vista previa no escribe; confirmar guarda las nuevas y salta las repetidas; sin la 061, 503. */
const { getTeacherViewer, consultas, valores, estado } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  consultas: [] as string[],
  valores: [] as unknown[][],
  estado: { conLa061: true, yaEstan: [] as string[] },
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...params: unknown[]) => {
    const texto = strings.join('?').replace(/\s+/g, ' ')
    consultas.push(texto)
    valores.push(params)
    if (texto.includes('FROM teacher_programs')) return Promise.resolve(params.includes(5) && params.includes('irina') ? [{ id: 5, subject_name: 'Matemática' }] : [])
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
  valores.length = 0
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
    expect((await post({ preguntas: [item(1, buena)], materiaId: 5, confirmar: true })).status).toBe(503)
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
    const r = await (await post({ preguntas: [item(1, buena), item(2, otra)], materiaId: 5, confirmar: true })).json()
    expect(r.guardadas).toBe(1)
    expect(consultas.filter((c) => c.includes('INSERT INTO banco_guardadas'))).toHaveLength(1)
  })

  const materiaGuardada = () => valores[consultas.findIndex((c) => c.includes('INSERT INTO banco_guardadas'))][4]

  it('LS10 · al guardar, sin materia: 400, con el mensaje de textos.ts y nada se escribe', async () => {
    for (const materiaId of [undefined, null]) {
      const r = await post({ preguntas: [item(1, buena)], materiaId, confirmar: true })
      expect(r.status).toBe(400)
      expect((await r.json()).error).toBe('Elegí la materia a la que van estas preguntas.')
    }
    expect(consultas).toHaveLength(0) // se corta antes de tocar la base
    expect(consultas.some((c) => c.includes('INSERT'))).toBe(false)
  })

  it('LS10 · una materiaId ajena o inexistente: 404 y nada se guarda', async () => {
    const r = await post({ preguntas: [item(1, buena)], materiaId: 99, confirmar: true })
    expect(r.status).toBe(404)
    expect((await r.json()).error).toBe('Esa materia no existe o no es tuya.')
    expect(consultas.some((c) => c.includes('INSERT'))).toBe(false)
  })

  it('LS10 · la vista previa no necesita materia (no escribe)', async () => {
    expect((await post({ preguntas: [item(1, buena)], confirmar: false })).status).toBe(200)
  })

  it('una materia propia se asigna, y se resuelve una sola vez aunque haya varias preguntas', async () => {
    await post({ preguntas: [item(1, buena), item(2, otra)], materiaId: 5, confirmar: true })
    expect(materiaGuardada()).toBe(5)
    expect(consultas.filter((c) => c.includes('FROM teacher_programs'))).toHaveLength(1)
  })

  it('rechaza por content-length un pedido de más de 3 MB, sin leerlo', async () => {
    const r = await POST(new Request('http://x', { method: 'POST', headers: { 'content-length': String(4 * 1024 * 1024) }, body: '{}' }))
    expect(r.status).toBe(413)
  })

  it('LS286 · sin content-length (chunked) o con uno falso, el pedido de más de 3 MB también es 413', async () => {
    const grande = item(1, { ...buena, explanation: 'x'.repeat(4 * 1024 * 1024) })
    expect((await post({ preguntas: [grande], confirmar: false })).status).toBe(413)
    const mentiroso = new Request('http://x', { method: 'POST', headers: { 'content-length': '10' }, body: JSON.stringify({ preguntas: [grande], confirmar: false }) })
    expect((await POST(mentiroso)).status).toBe(413)
  })

  it('LS296 · el tope se mide en bytes: texto con acentos que pasa en caracteres pero no en bytes es 413', async () => {
    // 'é' son 2 bytes: 1,6 M de caracteres (< 3 M) pesan 3,2 MB (> 3 MB).
    const acentos = item(1, { ...buena, explanation: 'é'.repeat(1_600_000) })
    const cuerpo = JSON.stringify({ preguntas: [acentos], confirmar: false })
    expect(cuerpo.length).toBeLessThan(3 * 1024 * 1024)
    expect(Buffer.byteLength(cuerpo, 'utf8')).toBeGreaterThan(3 * 1024 * 1024)
    const mentiroso = new Request('http://x', { method: 'POST', headers: { 'content-length': '10' }, body: cuerpo })
    expect((await POST(mentiroso)).status).toBe(413)
    // Con emojis (4 bytes cada uno, 2 caracteres UTF-16) pasa lo mismo.
    const emojis = JSON.stringify({ preguntas: [item(1, { ...buena, explanation: '😀'.repeat(800_000) })], confirmar: false })
    expect((await POST(new Request('http://x', { method: 'POST', body: emojis }))).status).toBe(413)
  })

  it('más de 100 preguntas en un pedido, 400', async () => {
    const muchas = Array.from({ length: 101 }, (_, i) => item(i + 1, buena))
    expect((await post({ preguntas: muchas, confirmar: false })).status).toBe(400)
  })

  it('sin la 061 el mensaje es el de textos.ts', async () => {
    estado.conLa061 = false
    const r = await post({ preguntas: [item(1, buena)], confirmar: false })
    expect((await r.json()).error).toMatch(/todavía no está disponible/)
  })
})
