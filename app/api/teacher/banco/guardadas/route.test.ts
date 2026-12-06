import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AP3. Sólo el docente dueño, con la pregunta validada, idempotente y con la válvula de la 061. Editar no toca las tareas. */
const { getTeacherViewer, consultas, estado } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  consultas: [] as { texto: string; valores: unknown[] }[],
  estado: { conLa061: true, existente: null as null | { id: number }, guardada: null as null | { pregunta: Record<string, unknown> } },
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?').replace(/\s+/g, ' ')
    consultas.push({ texto, valores })
    if (texto.includes("to_regclass('banco_guardadas')")) return Promise.resolve([{ tabla: estado.conLa061 ? 'banco_guardadas' : null }])
    if (texto.includes('SELECT id FROM banco_guardadas WHERE teacher_id = ? AND huella = ? LIMIT 1')) return Promise.resolve(estado.existente ? [estado.existente] : [])
    if (texto.includes('COUNT(*)')) return Promise.resolve([{ n: 3 }])
    if (texto.includes('FROM teacher_quizzes')) return Promise.resolve([{ id: 41, teacher_program_id: 13, subject_name: 'Matemática' }])
    if (texto.includes('INSERT INTO banco_guardadas')) return Promise.resolve([{ id: 77, nueva: true }])
    if (texto.includes('SELECT pregunta FROM banco_guardadas')) return Promise.resolve(estado.guardada ? [estado.guardada] : [])
    if (texto.includes('AND id <> ?')) return Promise.resolve([])
    if (texto.includes('DELETE FROM banco_guardadas')) return Promise.resolve([{ id: 77 }])
    return Promise.resolve([])
  },
}))

import { GET, POST } from './route'
import { DELETE, PATCH } from './[id]/route'
import { olvidarLa061 } from '@/lib/banco-guardadas-server'

const pregunta = { type: 'multiple_choice', question: '¿Cuál es par?', options: ['3', '8'], correctAnswer: 1, explanation: 'x' }
const post = (cuerpo: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }))
const patch = (cuerpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '77' }) })

beforeEach(() => {
  consultas.length = 0
  olvidarLa061()
  estado.conLa061 = true
  estado.existente = null
  estado.guardada = { pregunta }
  getTeacherViewer.mockResolvedValue({ id: 'irina' })
})

describe('banco guardadas', () => {
  it('sin docente no hay nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
    expect((await post({ pregunta })).status).toBe(401)
    expect((await patch({ enunciado: 'x' })).status).toBe(401)
  })

  it('válvula: sin la 061 avisa que no está disponible y no escribe', async () => {
    estado.conLa061 = false
    expect(await (await GET()).json()).toEqual({ disponible: false })
    expect((await post({ pregunta })).status).toBe(503)
    expect(consultas.some((c) => c.texto.includes('INSERT'))).toBe(false)
  })

  it('guarda una copia validada, con la materia de la tarea propia', async () => {
    expect(await (await GET()).json()).toEqual({ disponible: true })
    const r = await post({ pregunta, quizId: 41 })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ id: 77, yaEstaba: false })
    const insert = consultas.find((c) => c.texto.includes('INSERT INTO banco_guardadas'))!
    expect(insert.valores[0]).toBe('irina')
    expect(insert.valores).toContain(13)
    expect(insert.valores).toContain('Matemática')
    // la tarea se busca como del docente
    expect(consultas.find((c) => c.texto.includes('FROM teacher_quizzes'))!.valores).toEqual([41, 'irina'])
  })

  it('idempotente: la misma pregunta no se duplica', async () => {
    estado.existente = { id: 5 }
    const r = await post({ pregunta })
    expect(await r.json()).toEqual({ id: 5, yaEstaba: true })
    expect(consultas.some((c) => c.texto.includes('INSERT'))).toBe(false)
  })

  it('rechaza una pregunta que no es una pregunta', async () => {
    expect((await post({ pregunta: { type: 'inventado' } })).status).toBe(400)
    expect((await post({})).status).toBe(400)
  })

  it('editar cambia sólo banco_guardadas, nunca una tarea', async () => {
    const r = await patch({ enunciado: '¿Cuál es impar?', correcta: 0 })
    expect(r.status).toBe(200)
    expect((await r.json()).pregunta).toMatchObject({ question: '¿Cuál es impar?', correctAnswer: 0 })
    const escrituras = consultas.filter((c) => /^(UPDATE|INSERT|DELETE)/.test(c.texto.trim()))
    expect(escrituras.length).toBeGreaterThan(0)
    expect(escrituras.every((c) => c.texto.includes('banco_guardadas'))).toBe(true)
    expect(consultas.some((c) => c.texto.includes('teacher_quizzes'))).toBe(false)
    expect(consultas.find((c) => c.texto.trim().startsWith('UPDATE'))!.texto).toContain('teacher_id = ?')
  })

  it('edición inválida o de otra persona', async () => {
    expect((await patch({ correcta: 9 })).status).toBe(400)
    expect((await patch({})).status).toBe(400)
    estado.guardada = null
    expect((await patch({ enunciado: 'x' })).status).toBe(404)
  })

  it('borrar la saca del banco del docente', async () => {
    const r = await DELETE(new Request('http://x', { method: 'DELETE' }), { params: Promise.resolve({ id: '77' }) })
    expect(r.status).toBe(200)
    expect(consultas.find((c) => c.texto.includes('DELETE'))!.valores).toEqual([77, 'irina'])
  })
})
