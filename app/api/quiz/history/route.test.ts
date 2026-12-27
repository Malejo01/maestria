import { sinFragmentos, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS58 · GET /api/quiz/history con cursor. Sin `antesDe` responde como siempre (más `hayMas`); con él trae los 20 anteriores
 * a ese intento y sólo la lista. Base simulada: lo que se mira es qué se le pide y qué devuelve la ruta.
 */
const { viewer, sqlMock, consultas, filas } = vi.hoisted(() => ({
  viewer: { actual: { id: 'sofia', isGuest: false } as { id: string; isGuest: boolean } | null },
  sqlMock: vi.fn(),
  consultas: [] as { texto: string; valores: unknown[] }[],
  filas: { actual: [] as Record<string, unknown>[] },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/a-reforzar-alumno-server', () => ({ temasAReforzar: async () => [] }))

import { GET } from './route'

const intento = (n: number) => ({
  id: 1000 - n,
  subject: 'Matemática de Prueba',
  mode: 'practico',
  topics: ['Tema'],
  total_questions: 4,
  correct_answers: 3,
  incorrect_answers: 1,
  score: '7.50',
  passed: true,
  completed_at: new Date(Date.UTC(2026, 10, 30) - n * 3_600_000),
  cursor_cuando: new Date(Date.UTC(2026, 10, 30) - n * 3_600_000).toISOString().replace('.000Z', '.000000Z'),
  es_diagnostico: false,
  es_autodidacta: false,
})
const rows = (n: number) => Array.from({ length: n }, (_, i) => intento(i))

beforeEach(() => {
  viewer.actual = { id: 'sofia', isGuest: false }
  consultas.length = 0
  filas.actual = rows(21)
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = textoDeConsulta(partes, valores)
    consultas.push({ texto, valores: sinFragmentos(valores) })
    if (texto.includes('SELECT id FROM users')) return [{ id: 'sofia' }]
    if (texto.includes('LIMIT 21')) return filas.actual
    return []
  })
})

const pedir = (query = '') => GET(new Request(`http://localhost:3000/api/quiz/history${query}`))
const consultaDeIntentos = () => consultas.filter((c) => c.texto.includes('LIMIT 21')).at(-1)!

describe('GET /api/quiz/history · paginado (LS58)', () => {
  it('sin cursor: los 20 más recientes, `hayMas` y todo lo de siempre', async () => {
    const res = await pedir()
    const cuerpo = await res.json()
    expect(res.status).toBe(200)
    expect(cuerpo.attempts).toHaveLength(20)
    expect(cuerpo.hayMas).toBe(true)
    expect(cuerpo).toHaveProperty('mastery')
    expect(cuerpo).toHaveProperty('totals')
    expect(cuerpo).toHaveProperty('reinforce')
    // Sin cursor la consulta lleva NULL: no filtra nada.
    expect(consultaDeIntentos().valores).toEqual(['sofia', null, null, null])
  })

  it('con 20 o menos, `hayMas` es falso', async () => {
    filas.actual = rows(20)
    expect((await (await pedir()).json()).hayMas).toBe(false)
  })

  it('con cursor: pide los anteriores a ese intento y devuelve sólo la lista, `hayMas` y `siguiente`', async () => {
    filas.actual = rows(21)
    const res = await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.123456Z|55')}`)
    const cuerpo = await res.json()
    expect(Object.keys(cuerpo).sort()).toEqual(['attempts', 'hayMas', 'siguiente'])
    expect(cuerpo.attempts).toHaveLength(20)
    expect(cuerpo.hayMas).toBe(true)
    expect(consultaDeIntentos().valores).toEqual(['sofia', '2026-11-20T15:00:00.123456Z', '2026-11-20T15:00:00.123456Z', 55])
    // Los agregados no se recalculan por página.
    expect(consultas.some((c) => c.texto.includes('GROUP BY att.subject'))).toBe(false)
  })

  it('la última página: menos de 21 filas y `hayMas` falso', async () => {
    filas.actual = rows(7)
    const cuerpo = await (await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.123456Z|55')}`)).json()
    expect(cuerpo.attempts).toHaveLength(7)
    expect(cuerpo.hayMas).toBe(false)
  })

  it('un cursor mal formado se ignora: responde la primera página completa', async () => {
    for (const malo of ['basura', '2026-11-20T15:00:00.000Z|abc', 'infinity|', 'infinito|3', '2026-13-45T15:00:00Z|3', '2026-11-20T15:00:00.1234567Z|3', '|5', 'no-es-fecha|3', '2026-11-20T15:00:00.000Z|0']) {
      const cuerpo = await (await pedir(`?antesDe=${encodeURIComponent(malo)}`)).json()
      expect(cuerpo, malo).toHaveProperty('mastery')
    }
    expect(consultaDeIntentos().valores).toEqual(['sofia', null, null, null])
  })

  it('es del usuario de la sesión: todas las consultas de intentos llevan su id, nunca uno de la URL', async () => {
    await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.123456Z|55')}&userId=otra`)
    expect(consultaDeIntentos().valores[0]).toBe('sofia')
    expect(consultas.every((c) => !c.valores.includes('otra'))).toBe(true)
  })

  it('sin sesión: 401, sin tocar la base', async () => {
    viewer.actual = null
    const res = await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.123456Z|55')}`)
    expect(res.status).toBe(401)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('un invitado tampoco', async () => {
    viewer.actual = { id: 'g1', isGuest: true }
    expect((await pedir()).status).toBe(401)
  })

  it('el orden y el cursor son la misma clave: completed_at sin truncar, NULL como infinity, id de desempate', async () => {
    await pedir(`?antesDe=${encodeURIComponent('infinity|9')}`)
    const { texto, valores } = consultaDeIntentos()
    // El ORDER BY queda como el índice (user_id, completed_at DESC); el COALESCE sólo vive en la comparación del cursor.
    expect(texto).toContain('ORDER BY att.completed_at DESC, att.id DESC')
    expect(texto).not.toMatch(/ORDER BY[^\n]*(COALESCE|date_trunc)/)
    expect(texto).toContain("(COALESCE(att.completed_at, 'infinity'::timestamptz), att.id) < (")
    expect(texto).not.toContain('date_trunc')
    expect(valores).toEqual(['sofia', 'infinity', 'infinity', 9])
  })

  it('`siguiente` es el cursor de la última fila de la página, con microsegundos; null si no hay más', async () => {
    filas.actual = rows(21)
    filas.actual[19] = { ...filas.actual[19], id: 77, cursor_cuando: '2026-11-20T15:00:00.123456Z' }
    const cuerpo = await (await pedir()).json()
    expect(cuerpo.siguiente).toBe('2026-11-20T15:00:00.123456Z|77')
    // La columna auxiliar no viaja al cliente.
    expect(cuerpo.attempts[0]).not.toHaveProperty('cursor_cuando')
    filas.actual = rows(20)
    expect((await (await pedir()).json()).siguiente).toBeNull()
  })

  it('la consulta pide la fecha con microsegundos (US) y `infinity` si es nula', async () => {
    await pedir()
    expect(consultaDeIntentos().texto).toContain("COALESCE(to_char(att.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"'), 'infinity') AS cursor_cuando")
  })

  it('fecha nula al borde de la página: el cursor es `infinity|id` y la página siguiente se pide con él', async () => {
    // Caso 1: la última fila de la página tiene la fecha nula.
    filas.actual = [...rows(19), { ...intento(30), id: 5, completed_at: null, cursor_cuando: 'infinity' }, intento(31)]
    expect((await (await pedir()).json()).siguiente).toBe('infinity|5')
    // Caso 2: el cursor `infinity|5` se acepta tal cual (trae los de fecha nula con id menor y todos los que tienen fecha).
    await pedir(`?antesDe=${encodeURIComponent('infinity|5')}`)
    expect(consultaDeIntentos().valores).toEqual(['sofia', 'infinity', 'infinity', 5])
  })

  it('dos intentos en el mismo milisegundo con ids invertidos: el cursor conserva los microsegundos (nada se salta ni se repite)', async () => {
    // Mismo ms (…00.123), distintos µs y el id más grande con el µs más chico: el cursor del último de la página debe
    // distinguirlos, o la página siguiente saltaría o repetiría uno.
    filas.actual = [...rows(19), { ...intento(40), id: 900, cursor_cuando: '2026-11-20T15:00:00.123900Z' }, { ...intento(41), id: 100, cursor_cuando: '2026-11-20T15:00:00.123100Z' }]
    const siguiente = (await (await pedir()).json()).siguiente as string
    expect(siguiente).toBe('2026-11-20T15:00:00.123900Z|900')
    await pedir(`?antesDe=${encodeURIComponent(siguiente)}`)
    expect(consultaDeIntentos().valores).toEqual(['sofia', '2026-11-20T15:00:00.123900Z', '2026-11-20T15:00:00.123900Z', 900])
    expect(consultaDeIntentos().texto).not.toContain('date_trunc')
  })

  it('una página cuyas filas tienen la fecha nula igual se devuelve (no desaparece ni rompe)', async () => {
    filas.actual = [...rows(19), { ...intento(30), completed_at: null }, { ...intento(31), completed_at: null }]
    const cuerpo = await (await pedir()).json()
    expect(cuerpo.attempts).toHaveLength(20)
    expect(cuerpo.hayMas).toBe(true)
  })
})

describe('EQB37.1 · «Tareas con nota» y lo que espera corrección', () => {
  it('los totales no cuentan la tarea sin nada calificado; la práctica sí se cuenta', async () => {
    await GET(new Request('http://x/api/quiz/history'))
    const totales = consultas.find((c) => c.texto.includes('"deTarea"'))!.texto.replace(/\s+/g, ' ')
    expect(totales).toContain('COUNT(*) FILTER (WHERE att.assignment_id IS NULL OR att.total_questions > COALESCE(att.ungraded_answers, 0))::int AS attempts')
  })
})

describe('EQC1.9 · de qué tarea es cada intento', () => {
  it('la lista pide el título de la tarea y marca el intento de una tarea que ya no está', async () => {
    await pedir()
    const texto = consultaDeIntentos().texto.replace(/\s+/g, ' ')
    expect(texto).toContain('tq.title,')
    // Borrada la tarea, assignment_id queda en NULL pero attempt_number (sólo lo llevan las tareas) no.
    expect(texto).toContain('(att.assignment_id IS NULL AND att.attempt_number IS NOT NULL) AS tarea_quitada')
  })

  it('tarea, práctica, diagnóstico y «Me preparo solo» llegan al cliente con su título', async () => {
    filas.actual = [
      { ...intento(0), assignment_id: 3, title: 'Tarea 2', tarea_quitada: false },
      { ...intento(1), assignment_id: null, title: null, tarea_quitada: false },
      { ...intento(2), assignment_id: 4, title: 'Diagnóstico integral · Matemática de Prueba', tarea_quitada: false, es_diagnostico: true },
      { ...intento(3), assignment_id: null, title: null, tarea_quitada: false, es_autodidacta: true },
    ]
    const { attempts } = await (await pedir()).json()
    expect(attempts.map((a: { title: string | null }) => a.title)).toEqual(['Tarea 2', null, 'Diagnóstico integral · Matemática de Prueba', null])
    expect(attempts[2]).toMatchObject({ diagnostico: true })
    expect(attempts[2]).not.toHaveProperty('score')
    expect(attempts[3]).toMatchObject({ autodidacta: true, title: null })
  })

  it('las páginas anteriores también traen el título', async () => {
    filas.actual = [{ ...intento(0), assignment_id: 3, title: 'Tarea 2', tarea_quitada: false }]
    const { attempts } = await (await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.123456Z|55')}`)).json()
    expect(attempts[0].title).toBe('Tarea 2')
  })
})

describe('EQB40.1b · cada tarea del resumen dice si le falta algo', () => {
  it('sale de los intentos ya leídos, sin consulta nueva', async () => {
    const fila = (assignment_id: number, correct_answers: number, total_questions: number, ungraded_answers: number) => ({ id: assignment_id, assignment_id, subject: 'Lengua', correct_answers, total_questions, ungraded_answers, completed_at: '2026-12-01', respuestas: [] })
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const texto = partes.join('?')
      if (texto.includes('json_agg')) return [fila(1, 3, 5, 2), fila(2, 5, 5, 0)]
      if (texto.includes('DISTINCT ON (att.assignment_id)')) return [{ assignment_id: 1, subject: 'Lengua', mode: 'practico', correct: 3, graded: 3 }, { assignment_id: 2, subject: 'Lengua', mode: 'practico', correct: 5, graded: 5 }]
      if (texto.includes('SELECT id FROM users')) return [{ id: 'sofia' }]
      return []
    })
    const { mejoresDeTareas } = await (await pedir()).json()
    expect(mejoresDeTareas.map((m: { porCorregir?: number }) => m.porCorregir)).toEqual([2, undefined])
  })
})

describe('L8-0a · la tarea con todo sin corregir', () => {
  it('no entra en los mejores intentos, pero lo pendiente viaja con su materia y su modo, sin nada calificado', async () => {
    const fila = (id: number, assignment_id: number | null, correct_answers: number, total_questions: number, ungraded_answers: number) => ({ id, assignment_id, subject: 'Lengua', mode: 'teorico', correct_answers, total_questions, ungraded_answers, completed_at: '2026-12-01', respuestas: [] })
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const texto = partes.join('?')
      consultas.push({ texto, valores: [] })
      // Dos intentos de la tarea 7, ninguno con algo calificado; y una práctica sin corregir, que no es una tarea.
      if (texto.includes('json_agg')) return [fila(1, 7, 0, 3, 3), fila(2, 7, 0, 3, 3), fila(3, null, 0, 2, 2)]
      if (texto.includes('SELECT id FROM users')) return [{ id: 'sofia' }]
      return []
    })
    const { mejoresDeTareas } = await (await pedir()).json()
    expect(mejoresDeTareas).toEqual([{ assignment_id: 7, subject: 'Lengua', mode: 'teorico', correct: 0, graded: 0, porCorregir: 6 }])
    expect(consultas.find((c) => c.texto.includes('json_agg'))!.texto).toContain('att.mode')
  })
})
