import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Ronda U · U2 — PATCH /api/autodidacta/[id]: cambiar la fecha del examen corre
 * el pase una sola vez y nunca lo acorta. Se prueba contra `cambiarFechaDeExamen`
 * de verdad, con la base simulada, incluida la válvula sin la 043.
 */
const { viewer, sqlMock, fila, escrituras } = vi.hoisted(() => ({
  viewer: { actual: { id: 'sofia', isGuest: false } as { id: string; isGuest: boolean } | null },
  sqlMock: vi.fn(),
  fila: { actual: null as Record<string, unknown> | null },
  escrituras: [] as string[],
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
// L58 (C687): archivar reescribe la cookie de la barra; acá no se cuentan sus consultas (lo cubre route.l58a.test.ts).
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => false }))

import { PATCH } from './route'

const conId = (id: string) => ({ params: Promise.resolve({ id }) })
const pedir = (fechaExamen: unknown) =>
  new Request('http://localhost:3000/api/autodidacta/7', { method: 'PATCH', body: JSON.stringify({ fechaExamen }) })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-23T15:00:00Z'))
  viewer.actual = { id: 'sofia', isGuest: false }
  escrituras.length = 0
  fila.actual = { pase_hasta: '2026-12-17', pase_corrido_el: null, con_043: true }
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('SELECT to_jsonb(teacher_programs)')) return fila.actual ? [fila.actual] : []
    if (q.includes('UPDATE teacher_programs') && q.includes('subject_name')) {
      escrituras.push(q.replace(/\s+/g, ' '))
      return fila.actual ? [{ subject_name: valores[0] }] : []
    }
    if (q.includes('UPDATE teacher_programs')) {
      escrituras.push(q.replace(/\s+/g, ' '))
      return q.includes('RETURNING id') ? [{ id: 7 }] : []
    }
    return []
  })
})

describe('PATCH /api/autodidacta/[id] (U2)', () => {
  it('corre el pase a la fecha nueva + 7', async () => {
    const res = await PATCH(pedir('2026-12-20'), conId('7'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ fechaExamen: '2026-12-20', pase: '2026-12-27', resultado: 'corrido' })
    expect(escrituras.some((q) => q.includes('pase_corrido_el = NOW()'))).toBe(true)
  })

  it('si la fecha nueva lo acortaría, cambia la fecha pero no el pase', async () => {
    const res = await PATCH(pedir('2026-11-30'), conId('7'))
    expect(await res.json()).toEqual({ fechaExamen: '2026-11-30', pase: '2026-12-17', resultado: 'no-acorta' })
    expect(escrituras.some((q) => q.includes('fecha_examen'))).toBe(true)
    expect(escrituras.some((q) => q.includes('pase_hasta'))).toBe(false)
  })

  it('el segundo cambio no lo corre', async () => {
    fila.actual = { pase_hasta: '2026-12-27', pase_corrido_el: '2026-11-23T15:00:00Z', con_043: true }
    const res = await PATCH(pedir('2027-01-20'), conId('7'))
    expect(await res.json()).toEqual({ fechaExamen: '2027-01-20', pase: '2026-12-27', resultado: 'ya-corrido' })
    expect(escrituras.some((q) => q.includes('pase_hasta'))).toBe(false)
  })

  it('válvula: sin la 043 cambia la fecha y no toca el pase', async () => {
    fila.actual = { pase_hasta: '2026-12-17', pase_corrido_el: null, con_043: false }
    const res = await PATCH(pedir('2026-12-20'), conId('7'))
    expect(res.status).toBe(200)
    expect((await res.json()).pase).toBe('2026-12-17')
    expect(escrituras.some((q) => q.includes('pase_corrido_el'))).toBe(false)
  })

  it('sin pase, sólo la fecha', async () => {
    fila.actual = { pase_hasta: null, pase_corrido_el: null, con_043: true }
    const res = await PATCH(pedir('2026-12-20'), conId('7'))
    expect(await res.json()).toEqual({ fechaExamen: '2026-12-20', pase: null, resultado: 'sin-pase' })
  })

  it('rechaza una fecha pasada, una materia ajena y al invitado', async () => {
    expect((await PATCH(pedir('2026-11-01'), conId('7'))).status).toBe(400)
    fila.actual = null
    expect((await PATCH(pedir('2026-12-20'), conId('7'))).status).toBe(404)
    viewer.actual = { id: 'g', isGuest: true }
    expect((await PATCH(pedir('2026-12-20'), conId('7'))).status).toBe(401)
  })
})

describe('PATCH /api/autodidacta/[id] con nombre (LS24)', () => {
  const pedirNombre = (nombre: unknown) =>
    new Request('http://localhost:3000/api/autodidacta/7', { method: 'PATCH', body: JSON.stringify({ nombre }) })

  it('guarda un nombre válido, con espacios colapsados, y no toca la fecha ni el pase', async () => {
    const res = await PATCH(pedirNombre('  Didáctica   de la matemática '), conId('7'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ nombre: 'Didáctica de la matemática' })
    expect(escrituras).toHaveLength(1)
    expect(escrituras[0]).toContain('subject_name')
    expect(escrituras[0]).not.toContain('fecha_examen')
    expect(escrituras[0]).not.toContain('pase_')
  })

  it('rechaza un nombre muy corto, muy largo o que no es texto', async () => {
    expect((await PATCH(pedirNombre(' a '), conId('7'))).status).toBe(400)
    expect((await PATCH(pedirNombre('x'.repeat(121)), conId('7'))).status).toBe(400)
    expect((await PATCH(pedirNombre(42), conId('7'))).status).toBe(400)
    expect((await PATCH(pedirNombre('x'.repeat(120)), conId('7'))).status).toBe(200)
    expect(escrituras).toHaveLength(1)
  })

  it('saca los caracteres de control, de ancho cero y bidi', async () => {
    const res = await PATCH(pedirNombre('Ál\u200Bgebra\u202E \u0007II\u2066'), conId('7'))
    expect(await res.json()).toEqual({ nombre: 'Álgebra II' })
    expect((await PATCH(pedirNombre('\u200B\u200B a\u0000'), conId('7'))).status).toBe(400)

    const conSalto = await PATCH(pedirNombre('Análisis\nMatemático\tI'), conId('7'))
    expect(await conSalto.json()).toEqual({ nombre: 'Análisis Matemático I' })
  })

  it('otro dueño: 404; invitado: 401', async () => {
    fila.actual = null
    expect((await PATCH(pedirNombre('Álgebra'), conId('7'))).status).toBe(404)
    viewer.actual = { id: 'g', isGuest: true }
    expect((await PATCH(pedirNombre('Álgebra'), conId('7'))).status).toBe(401)
  })
})

describe('PATCH /api/autodidacta/[id] con archivar (BK3)', () => {
  const pedirArchivar = (archivar: unknown) =>
    new Request('http://localhost:3000/api/autodidacta/7', { method: 'PATCH', body: JSON.stringify({ archivar }) })
  const consultas: { q: string; valores: unknown[] }[] = []
  let filasAfectadas = 1

  beforeEach(() => {
    consultas.length = 0
    filasAfectadas = 1
    sqlMock.mockReset()
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      consultas.push({ q: partes.join('?').replace(/\s+/g, ' '), valores })
      return filasAfectadas > 0 ? [{ id: 7 }] : []
    })
  })

  it('«Aprobé» archiva: solo de su dueña, solo materias personales activas, y no toca fecha ni pase', async () => {
    const res = await PATCH(pedirArchivar(true), conId('7'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ archivada: true })
    expect(consultas).toHaveLength(1)
    expect(consultas[0].q).toContain('user_id =')
    expect(consultas[0].q).toContain('personal = TRUE')
    expect(consultas[0].q).not.toContain('fecha_examen')
    expect(consultas[0].q).not.toContain('pase_')
    expect(consultas[0].valores).toEqual(['archived', 7, 'sofia'])
  })

  it('con false la vuelve a la lista', async () => {
    const res = await PATCH(pedirArchivar(false), conId('7'))
    expect(await res.json()).toEqual({ archivada: false })
    expect(consultas[0].valores).toEqual(['active', 7, 'sofia'])
  })

  it('materia ajena o ya archivada: 404; algo que no es booleano: 400; invitado: 401', async () => {
    filasAfectadas = 0
    expect((await PATCH(pedirArchivar(true), conId('7'))).status).toBe(404)
    expect((await PATCH(pedirArchivar('si'), conId('7'))).status).toBe(400)
    viewer.actual = { id: 'g', isGuest: true }
    expect((await PATCH(pedirArchivar(true), conId('7'))).status).toBe(401)
  })

  it('un id inválido: 400', async () => {
    expect((await PATCH(pedirArchivar(true), conId('abc'))).status).toBe(400)
  })
})
