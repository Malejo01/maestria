import { beforeEach, describe, expect, it, vi } from 'vitest'

const consultas: { texto: string; valores: unknown[] }[] = []
let respuesta: unknown[] = []
/** Una respuesta por consulta, en orden; sin ellas, `respuesta`. */
let respuestas: unknown[][] = []
vi.mock('@/lib/db', () => ({
  sql: (partes: TemplateStringsArray, ...valores: unknown[]) => {
    consultas.push({ texto: partes.join('?'), valores })
    return Promise.resolve(respuestas.shift() ?? respuesta)  // un rechazo se pasa como `respuesta`
  },
}))

import { contarParaCorregir, ensayosParaCorregir } from './correcciones-server'
import { CONDICION_ESPERA } from './cortas-revisadas-server'

/** De «FROM» a «ORDER BY»/«LIMIT»: lo que decide QUÉ filas cuentan, sin el SELECT ni el orden. */
const filtro = (texto: string) => texto.slice(texto.indexOf('FROM quiz_answers')).split(/ORDER BY|LIMIT/)[0].replace(/-- EQB39\.1: [^\n]*/g, '').replace(/\s+/g, ' ').trim()
/** El comentario de SQL no decide nada; los JOIN que sólo traen datos para dibujar (nombre del alumno) no cambian el conteo. */
const sinDecorados = (f: string) => f.replace(/LEFT JOIN users u ON u\.id = att\.user_id /, '').replace(/\s+$/, '')

/** Lo opcional de la lista (una sola respuesta; un alumno en una tarea, EQB37.2): con NULL no filtra, y el conteo no lo lleva. */
const SOLO_DE_LA_LISTA = / AND \(\?::int IS NULL OR a\.id = \?::int\) -- EQB37\.2: [^.]*\. AND \(\?::text IS NULL OR att\.user_id = \?\) AND \(\?::int IS NULL OR asg\.id = \?\)/

beforeEach(() => {
  consultas.length = 0
  respuesta = []
  respuestas = []
})

describe('contarParaCorregir (BM2a)', () => {
  it('cuenta con COUNT(*), sin traer los ensayos', async () => {
    respuesta = [{ n: 7 }]
    expect(await contarParaCorregir('doc-1')).toBe(7)
    expect(consultas[0].texto).toMatch(/COUNT\(\*\)/)
    expect(consultas[0].texto).not.toMatch(/answer_payload,|q\.questions/)
  })

  it('filtra por el dueño (teacherId) igual que la lista', async () => {
    respuesta = [{ n: 0 }]
    await contarParaCorregir('doc-1')
    expect(consultas[0].valores).toContain('doc-1')
  })

  it('usa el mismo filtro que la lista de «Corregir respuestas»', async () => {
    respuesta = []
    await ensayosParaCorregir('doc-1')
    respuesta = [{ n: 0 }]
    await contarParaCorregir('doc-1')
    expect(sinDecorados(filtro(consultas[1].texto))).toBe(sinDecorados(filtro(consultas[0].texto)).replace(SOLO_DE_LA_LISTA, ''))
  })

  it('sin la migración (tabla ausente) da 0; otro error se propaga para que Hoy lo atrape', async () => {
    const { sql } = await import('@/lib/db')
    void sql
    respuesta = Promise.reject(Object.assign(new Error('x'), { code: '42P01' })) as never
    expect(await contarParaCorregir('doc-1')).toBe(0)
    respuesta = Promise.reject(new Error('boom')) as never
    await expect(contarParaCorregir('doc-1')).rejects.toThrow('boom')
  })
})

describe('L17-a · quién es y cuántas cortas le quedan', () => {
  const fila = (id: number, userId: string, tareaId: number) => ({ respuesta_id: id, intento_id: id, user_id: userId, tarea_id: tareaId, alumno: 'Ana', question_index: 0, created_at: '2026-12-27T00:00:00Z' })

  it('cada ensayo trae el alumnoId y las cortas en espera de esa tarea, con el filtro del docente y tope', async () => {
    const { sql } = await import('@/lib/db')
    void sql
    // La primera lectura son los ensayos; la segunda, las cortas agrupadas.
    const lecturas = [[fila(1, 'ana-1', 7), fila(2, 'ana-2', 7)], [{ user_id: 'ana-2', tarea_id: 7, n: 3 }]]
    respuestas = lecturas
    const { ensayos } = await ensayosParaCorregir('doc-1')
    expect(ensayos.map((e) => [e.alumnoId, e.cortasEnEspera])).toEqual([['ana-1', 0], ['ana-2', 3]])
    expect(consultas[1].valores).toContain('doc-1')
    expect(consultas[1].texto).toContain(CONDICION_ESPERA)
    expect(consultas[1].texto).toMatch(/GROUP BY[\s\S]*LIMIT 200/)
  })

  it('sin ensayos no hace la segunda lectura', async () => {
    await ensayosParaCorregir('doc-1')
    expect(consultas).toHaveLength(1)
  })
})

describe('EQD5.1 (1) · correccionYaConfirmada', () => {
  it('solo mira correcciones confirmadas por esa docente en un grupo suyo', async () => {
    const fuente = (await import('node:fs')).readFileSync('lib/correcciones-server.ts', 'utf8')
    const cuerpo = fuente.slice(fuente.indexOf('export async function correccionYaConfirmada'))
    const consulta = cuerpo.slice(0, cuerpo.indexOf('`) as'))
    expect(consulta).toContain('c.teacher_id = ${teacherId}')
    expect(consulta).toContain('ce.teacher_id = ${teacherId}')
    expect(consulta).toContain('ce.confirmada_el IS NOT NULL')
  })
})

describe('EQD5.1 · la segunda confirmación no pisa', () => {
  it('solo escribe la que encuentra la corrección sin confirmar, y la respuesta se toca solo si escribió', async () => {
    const fuente = (await import('node:fs')).readFileSync('lib/correcciones-server.ts', 'utf8')
    const cuerpo = fuente.slice(fuente.indexOf('export async function confirmarCorreccion'))
    expect(cuerpo).toContain('WHERE correcciones_ensayo.confirmada_el IS NULL')
    // NOW() es el de la transacción: coincide solo con la fila que escribió esta.
    expect(cuerpo).toContain('ce.confirmada_el = NOW()')
  })
})

describe('L44 · C568: las largas de un mismo intento, en el orden de la tarea', () => {
  it('desempata por intento y question_index', async () => {
    await ensayosParaCorregir('doc-1')
    expect(consultas[0].texto.replace(/\s+/g, ' ')).toContain('ORDER BY a.created_at ASC, att.id, a.question_index LIMIT 200')
  })
})
