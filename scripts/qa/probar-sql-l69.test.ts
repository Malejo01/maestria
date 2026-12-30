import { describe, expect, it, vi } from 'vitest'
import { anotando, consultaDeMedida, consultasDelCuerpo, nombreDeConsulta, type Pedido } from './lib/medir-consultas'

describe('medir consultas (L69)', () => {
  it('lee el cuerpo de una consulta sola y el de una transacción', () => {
    expect(consultasDelCuerpo(JSON.stringify({ query: 'SELECT 1', params: [] }))).toEqual([{ query: 'SELECT 1', params: [] }])
    expect(consultasDelCuerpo(JSON.stringify({ queries: [{ query: 'SELECT $1', params: ['a'] }] }))).toEqual([{ query: 'SELECT $1', params: ['a'] }])
  })

  it('anota las consultas y el tiempo, y deja la respuesta como venía', async () => {
    const respuesta = new Response('{"rows":[]}', { status: 200 })
    const pedidos: Pedido[] = []
    let t = 0
    const pedir = anotando(vi.fn(async () => respuesta) as unknown as typeof fetch, pedidos, () => (t += 5))
    expect(await pedir('http://x', { body: JSON.stringify({ query: 'SELECT 1' }) })).toBe(respuesta)
    expect(pedidos).toEqual([{ consultas: [{ query: 'SELECT 1', params: [] }], ms: 5, error: null }])
  })

  it('de un rechazo guarda el código y no el mensaje, que puede citar datos', async () => {
    const pedidos: Pedido[] = []
    const mala = async () => new Response(JSON.stringify({ code: '42703', message: 'dato de alguien' }), { status: 400 })
    await anotando(mala as typeof fetch, pedidos)('http://x', { body: '{"query":"SELECT x"}' })
    expect(pedidos[0].error).toBe('42703')
    expect(JSON.stringify(pedidos)).not.toContain('dato de alguien')
  })

  it('la medida envuelve la consulta, aunque termine en un comentario', () => {
    expect(consultaDeMedida('SELECT 1 -- fin')).toContain('-- fin\n) AS t')
  })

  it('el nombre sale de las tablas, sin datos', () => {
    expect(nombreDeConsulta('SELECT q.id FROM teacher_quizzes q CROSS JOIN LATERAL jsonb_array_elements(x)')).toBe('teacher_quizzes')
    expect(nombreDeConsulta('SELECT (SELECT 1 FROM pregunta_valoraciones v) FROM teacher_quizzes q')).toBe('pregunta_valoraciones + teacher_quizzes')
    expect(nombreDeConsulta('SELECT DISTINCT teacher_program_id AS id FROM teacher_quizzes')).toBe('teacher_quizzes (distinct)')
  })
})

describe('probar-sql-l69.ts', () => {
  const codigo = () => import('node:fs').then((fs) => fs.readFileSync('scripts/qa/probar-sql-l69.ts', 'utf8'))

  it('es de solo lectura: prende el modo, no corre en producción y no escribe', async () => {
    const texto = await codigo()
    expect(texto).toContain('prenderSoloLectura()')
    expect(texto).toContain('isRealProduction')
    expect(texto).toContain("'--env=staging'")
    expect(texto).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|TRUNCATE)\b/)
  })
})
