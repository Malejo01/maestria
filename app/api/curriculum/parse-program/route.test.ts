import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { guardAiCall } from '@/lib/ai-guard'
import { POST } from './route'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/auth', () => ({ auth: vi.fn(async () => ({ user: { id: 'u1' } })) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: {}, id: 'x', proveedor: 'x' }) }))

const generar = vi.mocked(generateObject)
const guardia = vi.mocked(guardAiCall)
const finish = vi.fn()
const fail = vi.fn()

const FIXTURES = join(process.cwd(), 'qa-fixtures', 'programas-terciario')
const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function pedido(bytes: Buffer, nombre: string, tipo: string) {
  const fd = new FormData()
  fd.append('file', new File([new Uint8Array(bytes)], nombre, { type: tipo }))
  return new Request('http://localhost/api/curriculum/parse-program', { method: 'POST', body: fd })
}

beforeEach(() => {
  vi.clearAllMocks()
  guardia.mockResolvedValue({ ok: true, finish, fail, actor: 'alumno' } as never)
})

describe('POST /api/curriculum/parse-program (BI7a)', () => {
  it('un archivo sin texto útil: 422 sin abrir el guard ni llamar a la IA', async () => {
    const res = await POST(pedido(Buffer.from('no soy un pdf'), 'roto.pdf', 'application/pdf'))
    expect(res.status).toBe(422)
    expect(guardia).not.toHaveBeenCalled()
    expect(generar).not.toHaveBeenCalled()
    expect(fail).not.toHaveBeenCalled()
  })

  it.each([
    ['didactica-de-la-matematica.pdf', 'application/pdf'],
    ['didactica-de-la-matematica.docx', MIME_DOCX],
  ])('el %s del fixture se lee y llega a la IA con sus unidades', async (nombre, tipo) => {
    generar.mockResolvedValue({
      object: { units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const res = await POST(pedido(readFileSync(join(FIXTURES, nombre)), nombre, tipo))
    expect(res.status).toBe(200)
    expect(guardia).toHaveBeenCalledTimes(1)
    const prompt = (generar.mock.calls[0][0] as { prompt: string }).prompt
    expect(prompt).toContain('Unidad 1')
    expect(prompt).toContain('sistema de numeración decimal')
    expect(finish).toHaveBeenCalled()
  })

  it('BI7f · devuelve el nombre de la materia que leyó la IA; sin nombre, no manda titulo', async () => {
    const docx = readFileSync(join(FIXTURES, 'didactica-de-la-matematica.docx'))
    generar.mockResolvedValueOnce({
      object: { materia: '  Didáctica de la Matemática ', units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const conNombre = await (await POST(pedido(docx, 'didactica.docx', MIME_DOCX))).json()
    expect(conNombre.titulo).toBe('Didáctica de la Matemática')
    generar.mockResolvedValueOnce({
      object: { materia: null, units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const sinNombre = await (await POST(pedido(docx, 'didactica.docx', MIME_DOCX))).json()
    expect(sinNombre.titulo).toBeUndefined()
    generar.mockResolvedValueOnce({
      object: { materia: 'M'.repeat(300), units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const largo = await (await POST(pedido(docx, 'didactica.docx', MIME_DOCX))).json()
    expect(largo.extractionMethod).toBe('ai')
    expect(largo.titulo).toHaveLength(120)
  })
})
