import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS499 · /api/user/tips. La lista y el alta van siempre con el id de la sesión (la base simulada anota las consultas);
 * un invitado o sin sesión no lee ni escribe nada: el alta le devuelve el eco para su almacenamiento local.
 */
const { getViewer, consultas, base } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  consultas: [] as { texto: string; valores: unknown[] }[],
  base: { filas: [] as unknown[], falla: false },
}))

vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    consultas.push({ texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores })
    if (base.falla) throw new Error('base caída')
    return base.filas
  },
}))

import { GET, POST } from './route'

const post = (cuerpo: unknown) => new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })
const apunte = { subject: 'Matemática', topicName: 'Fracciones', tip: 'Buscá el común denominador.' }

beforeEach(() => {
  vi.clearAllMocks()
  consultas.length = 0
  base.filas = []
  base.falla = false
  getViewer.mockResolvedValue({ id: 'alumna-1', isGuest: false })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('LS499 · GET /api/user/tips', () => {
  it('sin sesión o invitado: lista vacía sin consultar la base', async () => {
    getViewer.mockResolvedValue(null)
    expect(await (await GET()).json()).toEqual({ tips: [] })
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    expect(await (await GET()).json()).toEqual({ tips: [] })
    expect(consultas).toEqual([])
  })

  it('con cuenta: lee solo los apuntes del id de la sesión', async () => {
    base.filas = [{ id: 1 }]
    expect(await (await GET()).json()).toEqual({ tips: [{ id: 1 }] })
    expect(consultas).toHaveLength(1)
    expect(consultas[0].valores).toEqual(['alumna-1'])
    expect(consultas[0].texto).toContain('WHERE user_id =')
  })

  it('la base falla: un error, y no «no tenés consejos»', async () => {
    base.falla = true
    const res = await GET()
    expect(res.status).toBe(500)
    expect(await res.json()).not.toHaveProperty('tips')
  })
})

describe('LS499 · POST /api/user/tips', () => {
  it('cuerpo ilegible, sin datos o con campos que no son texto: 400 sin escribir', async () => {
    for (const cuerpo of ['no es json', {}, { ...apunte, tip: 5 }, { ...apunte, subject: { a: 1 } }, { ...apunte, tip: 'x'.repeat(50_000) }]) {
      expect((await POST(post(cuerpo))).status).toBe(400)
    }
    expect(consultas).toEqual([])
  })

  it('camino feliz: inserta con el id de la sesión, no con uno del cuerpo', async () => {
    base.filas = [{ id: 7, tip: apunte.tip }]
    const res = await POST(post({ ...apunte, userId: 'otra-persona', user_id: 'otra-persona' }))
    expect(res.status).toBe(200)
    expect((await res.json()).tip.id).toBe(7)
    const escrituras = consultas.filter((q) => /^INSERT/i.test(q.texto))
    expect(escrituras).toHaveLength(1)
    expect(escrituras[0].valores[0]).toBe('alumna-1')
    expect(escrituras[0].valores).not.toContain('otra-persona')
  })

  it('invitado o sin sesión: no se escribe nada, se devuelve el eco para guardarlo en el navegador', async () => {
    for (const viewer of [null, { id: 'g', isGuest: true }]) {
      getViewer.mockResolvedValue(viewer)
      const res = await POST(post(apunte))
      expect(res.status).toBe(200)
      expect((await res.json()).tip).toMatchObject({ subject: 'Matemática', topicName: 'Fracciones', resolved: false })
    }
    expect(consultas).toEqual([])
  })

  it('la base falla: 500', async () => {
    base.falla = true
    expect((await POST(post(apunte))).status).toBe(500)
  })
})

describe('EQC6.6 · POST /api/user/tips desde la pantalla de otra persona', () => {
  it('409 antes de escribir', async () => {
    const res = await POST(post({ ...apunte, duenio: 'guest_ana' }))
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('resultado_de_otra_cuenta')
    expect(consultas.filter((q) => /^INSERT/i.test(q.texto))).toEqual([])
  })

  it('el apunte propio entra, sin consultar de más', async () => {
    base.filas = [{ id: 7 }]
    expect((await POST(post({ ...apunte, duenio: 'alumna-1' }))).status).toBe(200)
    expect(consultas).toHaveLength(1)
    expect(consultas[0].texto).toMatch(/^INSERT/)
  })

  it('de un invitado que pasó a ser esta cuenta, también entra', async () => {
    base.filas = [{ id: 7 }]
    expect((await POST(post({ ...apunte, duenio: 'guest_viejo' }))).status).toBe(200)
    expect(consultas.filter((q) => /^INSERT/i.test(q.texto))).toHaveLength(1)
  })
})

describe('EQE5.2 · una pregunta que no cuenta no suma a «A reforzar»', () => {
  it('si su docente la sacó de la cuenta, no se anota', async () => {
    base.filas = [{ uno: 1 }]
    const r = await POST(post({ ...apunte, assignmentId: 9, questionId: 'q2' }))
    expect(await r.json()).toEqual({ tip: null })
    expect(consultas.some((c) => c.texto.startsWith('INSERT'))).toBe(false)
  })
  it('si cuenta, o fuera de una tarea, se anota como siempre', async () => {
    await POST(post({ ...apunte, assignmentId: 9, questionId: 'q2' }))
    await POST(post(apunte))
    expect(consultas.filter((c) => c.texto.startsWith('INSERT'))).toHaveLength(2)
  })
})
